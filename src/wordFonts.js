import { customFonts } from '@docx-editor.dev/core/editor'
import { packagedFonts } from '@docx-editor.dev/fonts'
import { setHarfBuzzWasmUrl } from '@docx-editor.dev/core/layout'
setHarfBuzzWasmUrl(new URL('harfbuzz.wasm', location.href).href)
const files = {
  Calibri: 'calibri',
  'Times New Roman': 'times timesbd timesi timesbi',
  Arial: 'arial arialbd ariali arialbi',
  'Arial Narrow': 'arialn arialnb arialni arialnbi',
  Cambria: 'cambria.ttc cambriab cambriai cambriaz',
  'Courier New': 'cour courbd couri courbi',
  'Segoe UI': 'segoeui',
  Verdana: 'verdana',
  Georgia: 'georgia',
  Consolas: 'consola',
  Candara: 'candara',
  Constantia: 'constan',
  Corbel: 'corbel',
  'Calibri Light': 'calibril - calibrili -',
  Tahoma: 'tahoma tahomabd - -',
  'Trebuchet MS': 'trebuc trebucbd trebucit trebucbi',
  'Comic Sans MS': 'comic comicbd comici comicz',
  'Bookman Old Style': 'bookos bookosb bookosi bookosbi',
  Impact: 'impact - - -',
  Century: 'century - - -',
}
const sources = Object.entries(files).flatMap(([family, str]) =>
  (str.includes(' ') ? str.split(' ') : ['', 'b', 'i', 'z'].map((s) => str + s)).flatMap((name, i) =>
    name === '-'
      ? []
      : [
          {
            url: new URL('fonts/' + name + (name.includes('.') ? '' : '.ttf'), location.href).href,
            family,
            weight: i % 2 ? 700 : 400,
            style: i > 1 ? 'italic' : 'normal',
          },
        ]
  )
)
export const localFaces = __MOBILE__
  ? packagedFonts()
  : customFonts({
      sources,
      substitute: {
        Helvetica: 'Arial',
        Aptos: { family: 'Calibri', match: 'similar' },
        'Aptos Display': { family: 'Calibri', match: 'similar' },
      },
    })
