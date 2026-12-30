// Install missing WebView APIs before evaluating PDF.js in the module worker.
// Re-export its handler for PDF.js's in-page fallback.
import './pdf-compat.mjs'
export {WorkerMessageHandler} from './pdf.worker.min.mjs'
