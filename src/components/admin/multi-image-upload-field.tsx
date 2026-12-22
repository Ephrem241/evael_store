"use client"

import { useRef, useState } from "react"
import { ArrowLeft, ArrowRight, ImageIcon, ImagePlus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"

import { useT } from "@/lib/i18n/provider"
import { ALLOWED_IMAGE_TYPES, uploadImage, type ImageBucket } from "@/lib/services/storage"
import { ImagePlaceholder } from "@/components/product/image-placeholder"
import { Button } from "@/components/ui/button"

export interface MultiImageLabels {
  legend: string
  hint: string
  add: string
  limit: string
  /** Shown on the first image; "" for none (a single-image field). */
  primaryBadge: string
  itemLabel: (n: number) => string
  moveEarlier: (n: number) => string
  moveLater: (n: number) => string
  remove: (n: number) => string
  moved: (to: number) => string
  removed: string
}

// Multi-image uploader with keyboard-accessible reordering and removal.
// Resizes in the browser and uploads to `bucket`; nothing is persisted until
// the parent form submits.
function MultiImageUploadField({
  id,
  bucket,
  max,
  value,
  onChange,
  labels,
  previewClassName = "w-28",
  aspectClassName = "aspect-square",
  error,
}: {
  id: string
  bucket: ImageBucket
  max: number
  value: string[]
  onChange: (urls: string[]) => void
  labels: MultiImageLabels
  previewClassName?: string
  aspectClassName?: string
  error?: string
}) {
  const t = useT()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const [uploading, setUploading] = useState(false)
  const [announcement, setAnnouncement] = useState("")
  const full = value.length >= max

  async function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    // Reset so choosing the same files again still fires onChange.
    event.target.value = ""
    if (files.length === 0) return

    const room = max - value.length
    if (files.length > room) toast.error(labels.limit)

    setUploading(true)
    let current = value
    for (const file of files.slice(0, room)) {
      const result = await uploadImage(bucket, file)
      if (!result.success) {
        toast.error(result.error)
        continue
      }
      current = [...current, result.url]
      onChange(current)
    }
    setUploading(false)
    if (current.length > value.length) toast.success(t("admin.upload.uploaded"))
  }

  function move(from: number, to: number, button: "earlier" | "later") {
    const next = [...value]
    const [url] = next.splice(from, 1)
    next.splice(to, 0, url)
    onChange(next)
    setAnnouncement(labels.moved(to + 1))
    // Follow the photo: the same button at its new place, or the other one
    // once it reaches an end of the list.
    requestAnimationFrame(() => {
      const item = listRef.current?.children[to]
      const wanted = item?.querySelector<HTMLButtonElement>(`[data-move="${button}"]:not(:disabled)`)
      ;(wanted ?? item?.querySelector<HTMLButtonElement>("[data-move]:not(:disabled)"))?.focus()
    })
  }

  function remove(index: number) {
    onChange(value.filter((_, i) => i !== index))
    setAnnouncement(labels.removed)
    inputRef.current?.parentElement?.querySelector<HTMLButtonElement>("[data-add]")?.focus()
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-charcoal">{labels.legend}</legend>
      <p id={`${id}-hint`} className="text-xs text-muted-text">
        {labels.hint} {t("admin.upload.hint")}
      </p>

      {value.length > 0 && (
        <ol ref={listRef} className="flex flex-wrap gap-3">
          {value.map((url, index) => {
            const n = index + 1
            return (
              <li key={url} className={cn("space-y-1.5", previewClassName)}>
                <div className="relative">
                  <ImagePlaceholder
                    seed={url}
                    icon={ImageIcon}
                    label={labels.itemLabel(n)}
                    imageUrl={url}
                    sizes="160px"
                    aspectClassName={aspectClassName}
                    className="rounded-lg"
                  />
                  {index === 0 && labels.primaryBadge && (
                    <span className="absolute top-1.5 left-1.5 rounded-md bg-brand-strong px-1.5 py-0.5 text-[11px] font-semibold text-white">
                      {labels.primaryBadge}
                    </span>
                  )}
                </div>
                <div className="flex justify-between">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    data-move="earlier"
                    disabled={index === 0}
                    aria-label={labels.moveEarlier(n)}
                    onClick={() => move(index, index - 1, "earlier")}
                  >
                    <ArrowLeft className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    data-move="later"
                    disabled={index === value.length - 1}
                    aria-label={labels.moveLater(n)}
                    onClick={() => move(index, index + 1, "later")}
                  >
                    <ArrowRight className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={labels.remove(n)}
                    onClick={() => remove(index)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <div>
        <input
          ref={inputRef}
          id={id}
          type="file"
          multiple
          accept={ALLOWED_IMAGE_TYPES.join(",")}
          onChange={handleFiles}
          aria-label={labels.add}
          aria-describedby={`${id}-hint`}
          className="sr-only"
          tabIndex={-1}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-add
          disabled={uploading || full}
          aria-describedby={`${id}-hint`}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus className="size-4" />
          {uploading ? t("admin.upload.uploading") : labels.add}
        </Button>
      </div>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      {error && <p className="text-xs text-error">{error}</p>}
    </fieldset>
  )
}

export { MultiImageUploadField }
