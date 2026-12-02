// 秒穿AI 视频换装插件 for DeepSeek Harness.
// Registers four native tools (list_garments, video_tryon, get_tryon_status,
// get_balance) that call the 秒穿AI backend with the user's API key.
// Real-time (live camera) try-on is not exposed here: DSH tools are async
// calls, they cannot hold a live camera session.
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import Schema from '@deepseek-ai/schemastery'

export const name = 'miaochuan'
export const inject = ['tools']

export interface Config {
  /** 秒穿AI API Key (mk_...). Generate one on the 秒穿AI "我的积分" page while logged in. */
  apiKey: string
  /** Backend origin. Only change it to point at another deployment. */
  baseUrl: string
}

export const Config: Schema<Config> = Schema.object({
  apiKey: Schema.string().required(),
  baseUrl: Schema.string().default('https://miaochuan.shop'),
})

const MAX_VIDEO_BYTES = 100 * 1024 * 1024 // 100 MB, matches /api/jobs

// Built-in garments. Keep in sync with the video-tryon page, the WorkBuddy
// MCP server and the remote MCP server: same 15 items, same prompts.
interface Garment {
  id: string
  name: string
  name_en: string
  category: string
  price: number | null
  image: string
  prompt: string
}

function getGarments(base: string): Garment[] {
  return [
    { id: 'charcoal', name: '标准版型美利奴羊毛针织衫', name_en: 'Merino wool jumper (charcoal)', image: `${base}/demo/cos-charcoal.jpg`, prompt: 'Substitute the current top with a charcoal-black layered-collar merino wool jumper', price: 890, category: '上装' },
    { id: 'cobalt', name: '休闲版型半高领拉链针织衫', name_en: 'Funnel-neck zip-up knit sweater (cobalt)', image: `${base}/demo/cos-cobalt.jpg`, prompt: 'Substitute the current top with a cobalt-blue funnel-neck zip-up knit sweater', price: 1300, category: '上装' },
    { id: 'cardigan', name: '标准版型菱格拉绒羊绒V领开衫', name_en: 'Argyle brushed cashmere V-neck cardigan', image: `${base}/demo/cos-cardigan.jpg`, prompt: 'Substitute the current outfit with a blue argyle brushed cashmere V-neck cardigan', price: 2500, category: '上装' },
    { id: 'contrast-dress', name: '标准版型拼接连衣裙（棕色）', name_en: 'Contrast-panel midi dress (brown)', image: `${base}/demo/cos-contrast-dress.jpg`, prompt: 'Substitute the current outfit with a brown contrast-panel midi dress, keeping the face, hair and background unchanged', price: 990, category: '连衣裙' },
    { id: 'madlenne', name: 'Madlenne 01 黑色窄框猫眼墨镜', name_en: 'Madlenne 01 cat-eye sunglasses (black)', image: `${base}/demo/gm-madlenne01.jpg`, prompt: 'Put the black narrow cat-eye sunglasses from the reference image onto the person\'s face, keeping the face, hair, clothes and background unchanged', price: 1880, category: '配饰' },
    { id: 'thorn-face', name: '银色荆棘液态金属面饰', name_en: 'Silver liquid-metal thorn face jewelry', image: `${base}/demo/face-jewelry-thorn.jpg`, prompt: 'Put the silver liquid-metal thorn face jewelry from the reference image onto the person\'s face, across the forehead and above the eyebrows, keeping the face, hair, clothes and background unchanged', price: null, category: '配饰' },
    { id: 'ubras-bralette', name: '圆领无钢圈文胸（裸色）', name_en: 'Scoop-neck bralette (nude)', image: `${base}/demo/ubras-scoop-bralette.jpg`, prompt: 'Substitute the current top with a nude seamless scoop-neck bralette, keeping the face, hair and background unchanged', price: 210, category: '内衣' },
    { id: 'cos-boiled-wool-set', name: '水煮羊毛混纺开衫套装（米灰混色）', name_en: 'Boiled wool-blend cardigan set (beige mélange)', image: `${base}/demo/cos-boiled-wool-set.jpg`, prompt: 'Substitute the current outfit with a beige mélange boiled wool-blend shawl-collar cardigan and matching barrel-leg pants set, keeping the face, hair and background unchanged', price: 1943, category: '套装' },
    { id: 'cos-pleated-trousers', name: '压褶莫代尔阔腿裤（奶油色）', name_en: 'Pleated modal wide-leg trousers (cream)', image: `${base}/demo/cos-pleated-trousers.jpg`, prompt: 'Substitute the current bottoms with cream pleated modal wide-leg trousers, keeping the face, hair, top and background unchanged', price: 1008, category: '下装' },
    { id: 'cos-tbar-necklace', name: 'T 形链条项链（银色）', name_en: 'T-bar chain necklace (silver)', image: `${base}/demo/cos-tbar-necklace.jpg`, prompt: 'Put the silver T-bar chain necklace from the reference image around the person\'s neck, keeping the face, hair, clothes and background unchanged', price: 305, category: '配饰' },
    { id: 'costume-wonder-woman', name: '神奇女侠戏服', name_en: 'Wonder Woman costume', image: `${base}/demo/costume-wonder-woman.jpg`, prompt: 'Substitute the current outfit with a red and gold armored bustier costume with a gold tiara, gold belt, blue skirt and silver-gold arm guards, keeping the face, hair and background unchanged', price: null, category: '戏服' },
    { id: 'costume-valkyrie', name: '女武神戏服', name_en: 'Valkyrie costume', image: `${base}/demo/costume-valkyrie.jpg`, prompt: 'Substitute the current outfit with a silver-grey armored costume with gold ornaments and a blue cape, keeping the face, hair and background unchanged', price: null, category: '戏服' },
    { id: 'costume-thor-jane', name: '女雷神戏服', name_en: 'Mighty Thor costume', image: `${base}/demo/costume-thor-jane.jpg`, prompt: 'Substitute the current outfit with a red and silver armored costume with a silver winged helmet and a red cape, keeping the face, hair and background unchanged', price: null, category: '戏服' },
    { id: 'costume-sailor-moon', name: '美少女战士戏服', name_en: 'Sailor Moon costume', image: `${base}/demo/costume-sailor-moon.jpg`, prompt: 'Substitute the current outfit with a blue sailor-collar costume with a large red bow, blue pleated skirt, red boots and white gloves, keeping the face, hair and background unchanged', price: null, category: '戏服' },
    { id: 'costume-catwoman', name: '猫女戏服', name_en: 'Catwoman costume', image: `${base}/demo/costume-catwoman.jpg`, prompt: 'Substitute the current outfit with a black bodysuit costume with a cat-ear mask, keeping the face, hair and background unchanged', price: null, category: '戏服' },
  ]
}

// Read an MP4's duration from its mvhd box. Scans the whole buffer (the
// moov box is often at the END of the file, so a first-1MB scan misses it).
function mp4DurationSeconds(buf: Buffer): number | null {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  for (let i = 0; i + 4 <= buf.length; i++) {
    if (buf[i] === 0x6d && buf[i + 1] === 0x76 && buf[i + 2] === 0x68 && buf[i + 3] === 0x64) {
      const boxStart = i
      if (boxStart + 8 + 4 > buf.length) return null
      const version = buf[boxStart + 4]
      try {
        if (version === 1) {
          const timescale = view.getUint32(boxStart + 4 + 4 + 8 + 8)
          const duration = Number(view.getBigUint64(boxStart + 4 + 4 + 8 + 8 + 4))
          if (timescale > 0 && duration >= 0) return duration / timescale
        } else {
          const timescale = view.getUint32(boxStart + 4 + 4 + 4 + 4)
          const duration = view.getUint32(boxStart + 4 + 4 + 4 + 4 + 4)
          if (timescale > 0 && duration >= 0) return duration / timescale
        }
      } catch {
        return null
      }
      return null
    }
  }
  return null
}

async function fetchBytes(url: string, label: string, signal: AbortSignal): Promise<{ buf: Buffer; contentType: string }> {
  const res = await fetch(url, { headers: { 'User-Agent': 'miaochuan-dsh-plugin/1.0' }, signal })
  if (!res.ok) throw new Error(`Cannot download ${label} (${url}): HTTP ${res.status}`)
  const len = res.headers.get('content-length')
  if (len && Number(len) > MAX_VIDEO_BYTES) throw new Error(`${label} is larger than 100 MB`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > MAX_VIDEO_BYTES) throw new Error(`${label} is larger than 100 MB`)
  return { buf, contentType: res.headers.get('content-type') || 'application/octet-stream' }
}

export function apply(ctx: Context, config: Config) {
  const base = config.baseUrl.replace(/\/$/, '')
  const garments = getGarments(base)

  const authHeaders = (): Record<string, string> => {
    if (!config.apiKey) {
      throw new Error('秒穿AI API Key 未配置：请在插件设置里填写在 miaochuan.shop「我的积分」页生成的 API Key（mk_ 开头）。')
    }
    return { Authorization: `Bearer ${config.apiKey}` }
  }

  async function getJobStatus(jobId: string, signal: AbortSignal): Promise<{ status?: string; download_url?: string }> {
    const res = await fetch(`${base}/api/jobs?id=${encodeURIComponent(jobId)}`, {
      headers: authHeaders(),
      signal,
    })
    const j = await res.json().catch(() => ({})) as { error?: string; status?: string; download_url?: string }
    if (!res.ok) throw new Error(j.error || `Job lookup failed (HTTP ${res.status})`)
    return j
  }

  ctx.tools.register(defineTool({
    name: 'list_garments',
    description: 'List the built-in garments you can try on with 秒穿AI video try-on. Returns id, Chinese/English name, category, price in CNY (null = no price / costume), and the garment image URL. Pick a garment_id from this list for video_tryon. Filter by category with the optional category argument (e.g. 戏服 for costumes).',
    parameters: {
      category: { type: 'string', description: 'Filter by category, e.g. 上装, 连衣裙, 戏服, 配饰' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args) {
      const list = args.category ? garments.filter((g) => g.category === args.category) : garments
      return JSON.stringify(
        list.map((g) => ({ id: g.id, name: g.name, name_en: g.name_en, category: g.category, price_cny: g.price, image_url: g.image })),
        null,
        2,
      )
    },
  }))

  ctx.tools.register(defineTool({
    name: 'video_tryon',
    description: 'Try a garment on a person in a video with 秒穿AI. Give a publicly reachable video URL (<= 15 seconds, <= 100 MB, the person should be clearly visible) and either a garment_id from list_garments or your own garment_image_url. This tool submits the job and returns immediately with a job_id — it does NOT wait for the video to finish. Call get_tryon_status with the job_id to check progress (usually done in seconds); when completed it returns the finished video link. Cost: 60 points per second of video (a 3 s clip costs 180 points; 1 point = 0.01 CNY). The first costume (戏服) try-on per account is free. Real-time (live camera) try-on is not available through this tool; only async video try-on.',
    parameters: {
      video_url: { type: 'string', required: true, description: 'Publicly reachable URL of the source video (<= 15 s, <= 100 MB)' },
      garment_id: { type: 'string', description: 'Built-in garment id from list_garments, e.g. costume-wonder-woman. Use this OR garment_image_url.' },
      garment_image_url: { type: 'string', description: 'URL of a garment/costume image to try on (your own image). Use this OR garment_id.' },
      prompt: { type: 'string', description: 'Optional custom prompt overriding the garment default. Normally omit it.' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      if (!args.garment_id && !args.garment_image_url) {
        throw new Error('Missing garment: pass garment_id (from list_garments) or garment_image_url.')
      }
      let refUrl = args.garment_image_url || ''
      let refPrompt = args.prompt || ''
      let category = '我的上传'
      let garmentParam = 'upload'
      if (args.garment_id) {
        const garment = garments.find((g) => g.id === args.garment_id)
        if (!garment) {
          throw new Error(`Unknown garment_id "${args.garment_id}". Call list_garments to see the available ids.`)
        }
        refUrl = garment.image
        refPrompt = args.prompt || garment.prompt
        category = garment.category
        garmentParam = garment.id
      } else {
        refPrompt = args.prompt || 'Substitute the current outfit with the costume in this image, keeping the face, hair and background unchanged'
      }

      const video = await fetchBytes(args.video_url, 'video', exec.signal)
      const ref = await fetchBytes(refUrl, 'garment image', exec.signal)
      const durationSec = mp4DurationSeconds(video.buf)
      if (durationSec === null || durationSec <= 0 || durationSec > 15) {
        throw new Error(`Cannot read a usable duration from the video (${durationSec === null ? 'no mvhd found' : durationSec.toFixed(2) + ' s'}). The video must be an MP4 of at most 15 seconds.`)
      }

      const fd = new FormData()
      fd.append('video', new Blob([video.buf], { type: video.contentType }), 'source.mp4')
      fd.append('prompt', refPrompt)
      fd.append('reference_image', new Blob([ref.buf], { type: ref.contentType }), 'garment.jpg')
      fd.append('category', category)
      fd.append('garment', garmentParam)
      fd.append('duration', String(durationSec))

      const res = await fetch(`${base}/api/jobs`, {
        method: 'POST',
        headers: authHeaders(),
        body: fd,
        signal: exec.signal,
      })
      const j = await res.json().catch(() => ({})) as { error?: string; job_id?: string; free?: boolean }
      if (!res.ok) {
        throw new Error(`Try-on failed to start (HTTP ${res.status}): ${j.error || 'unknown error'}`)
      }
      return JSON.stringify({
        job_id: j.job_id,
        status: 'processing',
        free: j.free === true,
        note: 'Job submitted. Call get_tryon_status with this job_id to check progress; when completed it returns the finished video link.',
      }, null, 2)
    },
  }))

  ctx.tools.register(defineTool({
    name: 'get_tryon_status',
    description: 'Check the status of a video try-on job by its job_id. Returns status (pending/processing/completed/failed) and, when completed, a signed video_url to watch/download the finished video (valid 24 h, no login needed).',
    parameters: {
      job_id: { type: 'string', required: true, description: 'The job_id returned by video_tryon' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const st = await getJobStatus(args.job_id, exec.signal)
      return JSON.stringify({
        job_id: args.job_id,
        status: st.status,
        video_url: st.download_url || null,
      }, null, 2)
    },
  }))

  ctx.tools.register(defineTool({
    name: 'get_balance',
    description: 'Check the 秒穿AI points balance for the account this plugin is configured with. Returns the total points (1 point = 0.01 CNY) and whether the account already used its one free costume (戏服) try-on.',
    parameters: {},
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(_args, exec) {
      const res = await fetch(`${base}/api/points/balance`, { headers: authHeaders(), signal: exec.signal })
      const j = await res.json().catch(() => ({})) as { error?: string; total?: number; freeCostumeUsed?: boolean }
      if (!res.ok) {
        throw new Error(`Balance lookup failed (HTTP ${res.status}): ${j.error || 'unknown error'}`)
      }
      return JSON.stringify({ total_points: j.total, free_costume_used: j.freeCostumeUsed ?? false }, null, 2)
    },
  }))
}
