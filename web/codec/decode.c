// Echo audio import. The worker supplies a seekable File and consumes mono PCM.
#include <errno.h>
#include <stdio.h>
#include <emscripten.h>
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/channel_layout.h>
#include <libavutil/mem.h>
#include <libswresample/swresample.h>

enum { IO_SIZE = 128 * 1024, RATE = 16000, BATCH = 12 * RATE };

// Look up heap views after each JS call, as WASM memory can grow.
EM_ASYNC_JS(int, read_bytes, (double offset, int count, uint8_t *dest), {
    try {
        const bytes = await Module['read'](offset, count);
        if (bytes.length !== count) return 2;
        HEAPU8.set(bytes, dest >>> 0);
        return 0;
    } catch (e) { return e instanceof RangeError ? 3 : 2; }
});

EM_ASYNC_JS(int, send_pcm, (const int16_t *samples, int count), {
    try {
        const start = samples >>> 1;
        await Module['pcm'](HEAP16.slice(start, start + count));
        return 0;
    } catch (e) { return e instanceof RangeError ? 3 : 2; }
});

typedef struct {
    int64_t pos, size;
    int error;
} Input;

static int read_packet(void *opaque, uint8_t *buf, int count) {
    Input *in = opaque;
    if (in->pos == in->size) return AVERROR_EOF;
    if (count > IO_SIZE) count = IO_SIZE;
    if (count > in->size - in->pos) count = (int)(in->size - in->pos);
    if (count <= 0) return AVERROR(EINVAL);
    int rc = read_bytes((double)in->pos, count, buf);
    if (rc) return in->error = AVERROR(rc == 3 ? ENOMEM : EIO);
    in->pos += count;
    return count;
}

static int64_t seek_file(void *opaque, int64_t offset, int whence) {
    Input *in = opaque;
    int64_t base;
    switch (whence & ~AVSEEK_FORCE) {
    case AVSEEK_SIZE: return in->size;
    case SEEK_SET: base = 0; break;
    case SEEK_CUR: base = in->pos; break;
    case SEEK_END: base = in->size; break;
    default: return AVERROR(EINVAL);
    }
    if (offset < -base || offset > in->size - base) return AVERROR(EINVAL);
    return in->pos = base + offset;
}

// Never follow playlist entries or external media references.
static int deny_open(AVFormatContext *ctx, AVIOContext **pb, const char *url,
                     int flags, AVDictionary **options) {
    return AVERROR(EACCES);
}

typedef struct {
    SwrContext *swr;
    AVChannelLayout layout;
    int rate, format;
    int16_t *samples;
    int used, emitted;
} Output;

// A NULL frame drains delayed samples. For normal input keep the planes
// non-NULL when retrieving excess samples so the filter isn't flushed early.
static int convert(Output *out, const AVFrame *frame) {
    const uint8_t *const *planes = frame ? (const uint8_t *const *)frame->extended_data : NULL;
    int count = frame ? frame->nb_samples : 0;
    for (;;) {
        uint8_t *dest = (uint8_t *)(out->samples + out->used);
        int n = swr_convert(out->swr, &dest, BATCH - out->used, planes, count);
        if (n < 0) return n;
        out->used += n;
        if (out->used < BATCH) return 0;
        int rc = send_pcm(out->samples, BATCH);
        if (rc) return AVERROR(rc == 3 ? ENOMEM : EIO);
        out->used = 0;
        out->emitted = 1;
        count = 0;
    }
}

static int process_frame(Output *out, const AVFrame *frame, const AVCodecContext *codec) {
    int rate = frame->sample_rate > 0 ? frame->sample_rate : codec->sample_rate;
    const AVChannelLayout *layout = frame->ch_layout.nb_channels ? &frame->ch_layout : &codec->ch_layout;
    if (rate <= 0 || layout->nb_channels <= 0) return AVERROR_INVALIDDATA;
    AVChannelLayout fallback = {0};
    if (layout->order == AV_CHANNEL_ORDER_UNSPEC || !av_channel_layout_check(layout)) {
        av_channel_layout_default(&fallback, layout->nb_channels);
        layout = &fallback;
    }
    if (!out->swr || rate != out->rate || frame->format != out->format ||
        av_channel_layout_compare(layout, &out->layout)) {
        // Stream parameters can change mid-file. Drain before reconfiguring.
        if (out->swr) {
            int rc = convert(out, NULL);
            if (rc < 0) return rc;
            swr_free(&out->swr);
        }
        out->rate = rate;
        out->format = frame->format;
        int rc = av_channel_layout_copy(&out->layout, layout);
        if (rc < 0) return rc;
        const AVChannelLayout mono = AV_CHANNEL_LAYOUT_MONO;
        rc = swr_alloc_set_opts2(&out->swr, &mono, AV_SAMPLE_FMT_S16, RATE,
                                 layout, frame->format, rate, 0, NULL);
        if (rc < 0) return rc;
        rc = swr_init(out->swr);
        if (rc < 0) return rc;
    }
    return convert(out, frame);
}

static int decode_packet(AVCodecContext *codec, AVPacket *packet, AVFrame *frame, Output *out) {
    int rc = avcodec_send_packet(codec, packet);
    if (rc < 0) return rc;
    while ((rc = avcodec_receive_frame(codec, frame)) >= 0) {
        rc = process_frame(out, frame, codec);
        av_frame_unref(frame);
        if (rc < 0) return rc;
    }
    return rc == AVERROR(EAGAIN) || rc == AVERROR_EOF ? 0 : rc;
}

// 0 success, 1 video without audio, 2 invalid or unsupported, 3 out of memory.
EMSCRIPTEN_KEEPALIVE int decode(double size) {
    if (!(size > 0 && size <= 9007199254740991.0) || (int64_t)size != size) return 2;
    Input in = {.size = (int64_t)size};
    Output out = {0};
    int rc = AVERROR(ENOMEM);
    AVFormatContext *fmt = avformat_alloc_context();
    AVIOContext *io = NULL;
    AVCodecContext *codec = NULL;
    AVPacket *packet = NULL;
    AVFrame *frame = NULL;
    const AVCodec *decoder = NULL;
    if (!fmt) goto done;
    uint8_t *buf = av_malloc(IO_SIZE);
    if (!buf) goto done;
    io = avio_alloc_context(buf, IO_SIZE, 0, &in, read_packet, NULL, seek_file);
    if (!io) { av_free(buf); goto done; }
    fmt->pb = io;
    fmt->io_open = deny_open;
    fmt->flags |= AVFMT_FLAG_CUSTOM_IO;
    rc = avformat_open_input(&fmt, NULL, NULL, NULL);
    if (rc < 0) goto done;
    rc = avformat_find_stream_info(fmt, NULL);
    if (rc == AVERROR(ENOMEM)) goto done;
    int index = av_find_best_stream(fmt, AVMEDIA_TYPE_AUDIO, -1, -1, &decoder, 0);
    if (index < 0) {
        // An unsupported audio track is different from a silent video.
        int video = 0, audio = 0;
        for (unsigned i = 0; i < fmt->nb_streams; i++) {
            AVStream *st = fmt->streams[i];
            if (st->codecpar->codec_type == AVMEDIA_TYPE_AUDIO) audio = 1;
            if (st->codecpar->codec_type == AVMEDIA_TYPE_VIDEO &&
                !(st->disposition & AV_DISPOSITION_ATTACHED_PIC)) video = 1;
        }
        rc = video && !audio ? 1 : AVERROR_INVALIDDATA;
        goto done;
    }
    AVStream *track = fmt->streams[index];
    for (unsigned i = 0; i < fmt->nb_streams; i++)
        if (fmt->streams[i] != track) fmt->streams[i]->discard = AVDISCARD_ALL;
    codec = avcodec_alloc_context3(decoder);
    packet = av_packet_alloc();
    frame = av_frame_alloc();
    out.samples = av_malloc_array(BATCH, sizeof(*out.samples));
    if (!codec || !packet || !frame || !out.samples) { rc = AVERROR(ENOMEM); goto done; }
    rc = avcodec_parameters_to_context(codec, track->codecpar);
    if (rc < 0) goto done;
    codec->pkt_timebase = track->time_base;
    codec->thread_count = 1;
    rc = avcodec_open2(codec, decoder, NULL);
    if (rc < 0) goto done;
    while ((rc = av_read_frame(fmt, packet)) >= 0) {
        if (packet->stream_index == index) rc = decode_packet(codec, packet, frame, &out);
        av_packet_unref(packet);
        if (rc < 0) goto done;
    }
    if (rc != AVERROR_EOF) goto done;
    rc = decode_packet(codec, NULL, frame, &out);
    if (rc < 0) goto done;
    if (out.swr) rc = convert(&out, NULL);
    if (rc < 0) goto done;
    if (out.used) rc = send_pcm(out.samples, out.used);
    else if (!out.emitted) rc = AVERROR_INVALIDDATA;

done:
    av_free(out.samples);
    av_channel_layout_uninit(&out.layout);
    swr_free(&out.swr);
    av_frame_free(&frame);
    av_packet_free(&packet);
    avcodec_free_context(&codec);
    avformat_close_input(&fmt);
    if (io) av_freep(&io->buffer);
    avio_context_free(&io);
    if (in.error) rc = in.error;
    if (rc == AVERROR(ENOMEM)) return 3;
    return rc < 0 ? 2 : rc;
}
