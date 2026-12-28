import fs from 'node:fs'

const [, , inPath, outPath] = process.argv
const css = fs.readFileSync(inPath, 'utf8')

function prefixList(list) {
  return list
    .split(',')
    .map((s) => {
      s = s.trim()
      if (!s) return ''
      if (s.startsWith('.tfu')) return s
      if (s === ':root' || s === 'body' || s === 'html') return '.tfu'
      if (s === '*') return '.tfu, .tfu *'
      return `.tfu ${s}`
    })
    .filter(Boolean)
    .join(', ')
}

function transform(input) {
  let out = ''
  let i = 0
  while (i < input.length) {
    if (input.startsWith('/*', i)) {
      const end = input.indexOf('*/', i + 2)
      out += input.slice(i, end < 0 ? input.length : end + 2)
      i = end < 0 ? input.length : end + 2
      continue
    }
    const ws = input.slice(i).match(/^\s+/)
    if (ws) {
      out += ws[0]
      i += ws[0].length
      continue
    }
    if (input[i] === '@') {
      const brace = input.indexOf('{', i)
      if (brace < 0) {
        out += input.slice(i)
        break
      }
      const header = input.slice(i, brace).trim()
      let depth = 0
      let j = brace
      for (; j < input.length; j++) {
        if (input[j] === '{') depth++
        else if (input[j] === '}') {
          depth--
          if (depth === 0) {
            j++
            break
          }
        }
      }
      if (/^@(media|supports)/.test(header)) {
        out += `${header}{${transform(input.slice(brace + 1, j - 1))}}`
      } else {
        out += input.slice(i, j)
      }
      i = j
      continue
    }
    const brace = input.indexOf('{', i)
    if (brace < 0) {
      out += input.slice(i)
      break
    }
    const sels = input.slice(i, brace)
    let depth = 0
    let j = brace
    for (; j < input.length; j++) {
      if (input[j] === '{') depth++
      else if (input[j] === '}') {
        depth--
        if (depth === 0) {
          j++
          break
        }
      }
    }
    out += prefixList(sels) + input.slice(brace, j)
    i = j
  }
  return out
}

const scoped = transform(css)
const extra = `
.tfu{--navy:#102b46;--navy2:#173d5a;--teal:#168b9b;--teal-dark:#087486;--ink:#20394d;--muted:#82929d;--line:#e5ecef;--bg:#f3f7f8;--white:#fff;--green:#16866f;--amber:#b77d2d;--red:#bd6262;--blue:#397da5;--shadow:0 5px 18px rgba(24,53,72,.045);color:var(--ink);font:13px Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
.tfu .content{padding:0}
.tfu .shell{max-width:none}
.tfu .hidden,.tfu .hidden-row{display:none!important}
`
fs.writeFileSync(outPath, `/* Seguimiento técnico v10 — fully scoped under .tfu */\n${scoped}\n${extra}`)
const out = fs.readFileSync(outPath, 'utf8')
const naked = out.match(/\}(?!\s*\.tfu)(?!\s*@)([.#a-zA-Z*][^{]{0,40})\{/g) || []
console.log(JSON.stringify({ size: out.length, tfuKpi: (out.match(/\.tfu\s+\.kpi\{/g) || []).length, naked: naked.slice(0, 8) }))
