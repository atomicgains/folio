// Only this short-lived worker parses the unchanged model weights. No remote model or storage.
import weights from './weights.json'
import { createReport } from './report.mjs'

const analyze = createReport(JSON.parse(weights))
self.onmessage = ({ data }) => {
  try {
    self.postMessage(analyze(data.text, data.preview))
  } catch {
    self.postMessage({ error: 'Unable to check this passage. Try a shorter selection.' })
  }
}
