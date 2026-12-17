import { useLayoutEffect, useRef, useState } from 'react'
import { Check, Copy, Download, Expand, LoaderCircle, TriangleAlert } from 'lucide-react'
import { CardContent } from './CardContent'
import { CardViewer, useCardViewer } from './CardViewer'
import { exportCard } from './exportCard'
import { cardText } from './generateDietaryCard'
import type { DietaryCard } from './types'

const filename = 'Beyond-the-Menu-Dietary-Card.png'

export function CardActions({ card, zh, scope }: { card: DietaryCard; zh: boolean; scope: string }) {
  const { layer, open, close } = useCardViewer(scope)
  const [copy, setCopy] = useState<'idle' | 'done' | 'manual'>('idle')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [image, setImage] = useState('')
  const active = useRef(true)
  const text = cardText(card)
  const t = (en: string, cn: string) => zh ? cn : en

  useLayoutEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  useLayoutEffect(() => () => { if (image) URL.revokeObjectURL(image) }, [image])

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text)
      setCopy('done')
    } catch {
      setCopy('manual')
    }
  }

  async function saveImage() {
    setSaving(true)
    setFailed(false)
    try {
      const blob = await exportCard(card)
      if (!active.current) return
      const url = URL.createObjectURL(blob)
      setImage(url)
      const link = document.createElement('a')
      link.download = filename
      link.href = url
      document.body.append(link)
      link.click()
      link.remove()
    } catch {
      setFailed(true)
    } finally { setSaving(false) }
  }

  return <div className="dc-actions">
    {card.notices.length > 0 && <aside className="dc-review" role="note">
      <TriangleAlert size={19} />
      <div>
        {card.notices.map((notice, i) => <p key={i}>{zh ? notice.textZh : notice.textEn}</p>)}
      </div>
    </aside>}
    <button type="button" className="dc-primary" onClick={() => open('staff')}>
      <Expand size={20} />{t('Show to Staff', '出示给店员')}
    </button>
    <div className="dc-tools">
      <button type="button" disabled={saving} onClick={saveImage}>
        {saving ? <LoaderCircle className="animate-spin" size={18} /> : <Download size={18} />}
        {saving ? t('Saving…', '生成中…') : t('Save as Image', '保存图片')}
      </button>
      <button type="button" onClick={copyText} aria-label={t('Copy Text', '复制文字')}>
        {copy === 'done' ? <Check size={18} /> : <Copy size={18} />}
        <span role="status">{copy === 'done' ? t('Copied', '已复制') : t('Copy Text', '复制文字')}</span>
      </button>
    </div>
    {copy === 'manual' && <label className="dc-manual">
      {t('Select the text below and copy it manually.', '请选择下方文字手动复制。')}
      <textarea readOnly rows={6} value={text} onFocus={e => e.target.select()} autoFocus />
    </label>}
    {failed && <p role="alert">{t('Image export failed. Copy the text or take a screenshot.', '图片生成失败，请复制文字或截图。')}</p>}
    {image && !failed && <button type="button" className="dc-preview" onClick={() => open('image')}>
      {t('View image', '预览图片')}
    </button>}
    {layer === 'staff' && <CardViewer mode="staff" close={close} zh={zh}><CardContent card={card} /></CardViewer>}
    {layer === 'image' && image && <CardViewer mode="image" close={close} zh={zh}>
      <p>{t('Touch and hold the image to save it.', '长按图片即可保存。')}</p>
      <img src={image} alt={t('Bilingual dietary card', '双语饮食沟通卡')} />
      <a download={filename} href={image}>{t('Download PNG', '下载 PNG')}</a>
    </CardViewer>}
  </div>
}
