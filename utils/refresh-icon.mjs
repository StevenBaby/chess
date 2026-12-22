import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const svgSource = resolve(root, 'assets/icon.svg')
const pngSource = resolve(root, 'assets/icon.png')
const fontsDir = resolve(root, 'assets/fonts')

function run(command, options = {}) {
  const result = spawnSync(command, {
    stdio: 'inherit',
    cwd: root,
    shell: true,
    ...options,
  })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

// 优先使用 SVG 母版：渲染为 1024x1024 透明 PNG
if (existsSync(svgSource)) {
  const fontFiles = existsSync(fontsDir)
    ? readdirSync(fontsDir)
        .filter((f) => /\.(ttf|otf|ttc)$/i.test(f))
        .map((f) => resolve(fontsDir, f))
    : []
  const resvg = new Resvg(readFileSync(svgSource), {
    fitTo: { mode: 'width', value: 1024 },
    font: {
      loadSystemFonts: true,
      fontFiles,
      defaultFontFamily: 'Microsoft YaHei',
    },
  })
  writeFileSync(pngSource, resvg.render().asPng())
  // 同步一份给前端「关于」弹窗使用
  copyFileSync(pngSource, resolve(root, 'web/icon.png'))
  console.log(`Rendered assets/icon.svg -> assets/icon.png (fonts: ${fontFiles.length})`)
} else if (!existsSync(pngSource)) {
  console.error('Missing icon source: assets/icon.svg (or assets/icon.png)')
  process.exit(1)
}

// 生成各平台图标（icon.ico / icon.icns / 各尺寸 PNG / Store logo）
run(`npx tauri icon "${pngSource}" -o assets/icons`)

// 桌面版用不到移动端图标
for (const dir of ['assets/icons/android', 'assets/icons/ios']) {
  const path = resolve(root, dir)
  if (existsSync(path)) rmSync(path, { recursive: true, force: true })
}

// 让 Rust 构建脚本重新把新图标嵌入 exe
run('cargo clean -p chess', { cwd: resolve(root, 'src/tauri') })

console.log('Icons refreshed. Run `npm run dev` or `npm run build`.')
