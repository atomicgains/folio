// All elements in both starting decks remain native, editable PowerPoint objects.
const pptxgen = require('pptxgenjs')
const fs = require('node:fs')
const { unzipSync, zipSync, strFromU8, strToU8 } = require('fflate')
async function create(name) {
  const deck = new pptxgen()
  deck.layout = 'LAYOUT_WIDE'
  deck.author = 'Folio'
  deck.company = 'Folio'
  deck.title = name === 'slides' ? 'New presentation' : 'Project update'
  deck.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial', lang: 'en-US' }
  const ink = '103F36',
    mint = '98E3C2',
    white = 'FFFFFF'
  const text = (s, str, x, y, w, h, size, color = ink, bold = false) =>
    s.addText(str, {
      isTextBox: true,
      x,
      y,
      w,
      h,
      fontFace: 'Arial',
      fontSize: size,
      bold,
      color,
      margin: 0,
      align: 'left',
      valign: 'middle',
      paraSpaceAfter: 0,
    })
  const slide = deck.addSlide()
  if (name === 'pitch') {
    slide.background = { color: ink }
    slide.addShape(deck.ShapeType.rect, {
      x: 9.36,
      y: 0,
      w: 3.974,
      h: 7.5,
      line: { transparency: 100 },
      fill: { color: mint },
    })
    text(slide, 'PROJECT UPDATE', 0.84, 0.78, 7, 0.34, 14, mint, true)
    text(slide, 'Project name', 0.8, 2.37, 8.45, 1.35, 56, white, true)
    text(slide, 'A short summary of what has changed', 0.84, 3.89, 8, 0.73, 22, white)
    text(slide, 'Your name     /     Date', 0.84, 6.36, 7, 0.51, 16, mint)
    slide.addNotes('Introduce the project and the decision you need today.')
    let s = deck.addSlide()
    text(s, '01      PROGRESS', 0.85, 0.65, 8, 0.35, 14, '16735C', true)
    text(s, 'What changed this month?', 0.82, 1.25, 11.8, 1, 39, ink, true)
    text(s, 'Describe the most important result and why it matters.', 0.85, 2.55, 11.4, 0.8, 23)
    s.addTable(
      [
        ['Milestone', 'Owner', 'Status'],
        ['First milestone', 'Name', 'Complete'],
        ['Second milestone', 'Name', 'In progress'],
        ['Third milestone', 'Name', 'Next up'],
      ].map((row, i) =>
        row.map((str) => ({
          text: str,
          options: {
            bold: !i,
            color: i ? ink : white,
            fill: { color: !i ? ink : i % 2 ? 'EBF5F0' : 'F6FAF8' },
          },
        }))
      ),
      {
        x: 0.85,
        y: 3.76,
        w: 11.6,
        h: 2.85,
        colW: [5.1, 3, 3.5],
        fontFace: 'Arial',
        fontSize: 17,
        border: { type: 'solid', color: white, pt: 1 },
        margin: 0.13,
        autoPage: false,
      }
    )
    s.addNotes('Update the milestones, names and status before presenting.')
    s = deck.addSlide()
    text(s, '02      NEXT STEPS', 0.85, 0.65, 8, 0.35, 14, '16735C', true)
    text(s, 'What needs a decision?', 0.82, 1.25, 11.8, 1, 39, ink, true)
    ;['Decision to make', 'Person responsible', 'Date to follow up'].forEach((str, i) => {
      text(s, '0' + (i + 1), 0.85, 2.82 + i * 1.18, 1, 0.72, 22, '16735C', true)
      text(s, str, 2, 2.82 + i * 1.18, 10.45, 0.72, 24)
    })
    s.addNotes('Confirm owners and timing.')
  }
  const archive = unzipSync(new Uint8Array(await deck.write({ outputType: 'arraybuffer' })))
  for (const name of Object.keys(archive)) if (name.endsWith('/')) delete archive[name]
  // PptxGenJS 4.0.1 numbers a table from its own list. Normalise our generated
  // template before shipping, never renumber shapes in a user's deck.
  for (const part of Object.keys(archive).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) {
    let next = 1
    archive[part] = strToU8(
      strFromU8(archive[part]).replace(/<p:cNvPr id="\d+"/g, () => '<p:cNvPr id="' + next++ + '"')
    )
  }
  fs.writeFileSync('build/assets/' + name + '.pptx', zipSync(archive, { level: 6 }))
}
;(async () => {
  fs.mkdirSync('build/assets', { recursive: true })
  await create('slides')
  await create('pitch')
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
