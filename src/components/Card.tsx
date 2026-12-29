import { Fragment } from 'react'
import { Layers, X } from 'lucide-react'
import type { Library } from '../item-merge'
import type { CardType, CardTypeList, CreditKind, CrossSiteList, ParsedItem, ParsedName } from '../model'

export type Credit = CrossSiteList | { kind: CreditKind, parsed: ParsedName, siteId: string, cover?: string }

export function ListPreview({ list, imageSrcOverride }: { list: CardTypeList, imageSrcOverride?: string }) {
    return (
        <div className="relative w-full aspect-[4/3] bg-gray-900 overflow-hidden flex items-center justify-center">
            <Layers className="text-gray-500" />
            {list.previewImgs.map((img, index) => (
                <img key={index} src={imageSrcOverride ?? img} alt=""
                    style={{ top: (14 + (index - (list.previewImgs.length - 1) / 2) * 9) + '%',
                        left: (14 + (index - (list.previewImgs.length - 1) / 2) * 9) + '%' }}
                    className="absolute object-cover w-[72%] h-[72%] rounded border border-gray-400 bg-gray-800 shadow-md" />
            ))}
        </div>
    )
}

interface CardProps {
    data: CardType | ParsedItem
    library: Library
    imageSrcOverride?: string
    onClick: () => void
    onCopy: (text: string) => void
    onCredit: (credit: Credit) => void
    onRemove?: () => void
}

export function CardUI({ data, library, imageSrcOverride, onClick, onCopy, onCredit, onRemove }: CardProps) {
    const card = 'rj' in data ? library.items.get(data.rj) ?? data : data
    const list = 'type' in card && card.type === 'list' ? card : undefined
    const title = 'rj' in card ? card.rj : card.type === 'item' ? card.key : card.title
    const cover = imageSrcOverride ?? ('cover' in card ? card.cover : undefined)

    function credits(kind: CreditKind) {
        if ('rj' in card) {
            const { siteId } = card.source
            return (card[kind] ?? []).map(parsed => ({
                title: library.lookup(kind, parsed, siteId)?.title ?? parsed.name,
                credit: { kind, parsed, siteId, cover: card.cover },
            }))
        }
        if (card.type === 'list') return []
        return card[kind].flatMap(key => {
            const credit = library.credit(key)
            return credit ? [{ title: credit.title, credit }] : []
        })
    }

    return (
        <div
            className="group flex flex-col border border-gray-700 rounded-md overflow-hidden bg-gray-800 cursor-pointer hover:border-gray-500 transition-colors shadow-sm relative"
            onClick={onClick}
        >
            {list ? (
                <ListPreview list={list} imageSrcOverride={imageSrcOverride} />
            ) : (
                <div className="relative w-full aspect-[4/3] bg-gray-200 overflow-hidden">
                    {cover && <img src={cover} alt={title} className="absolute inset-0 object-contain w-full h-full" />}
                </div>
            )}
            <div className="p-2 border-t border-gray-700">
                <div className="min-w-0 h-22 overflow-x-hidden overflow-y-auto text-sm leading-7 break-words">
                    {list ? (
                        <><span className="text-xs text-teal-400">{list.kind === 'site' ? new URL(list.source.url).hostname : list.kind === 'cv' ? 'CV' : '社团'}</span>
                            <div>{title}</div></>
                    ) : (
                        <button type="button" title={'点击复制：' + title}
                            className="border-0 p-0 bg-transparent font-medium text-gray-100 cursor-pointer hover:text-blue-300 hover:underline"
                            onClick={event => { event.stopPropagation(); onCopy(title) }}>
                            {title}
                        </button>
                    )}
                    {[...credits('circle'), ...credits('cv')].map(({ title, credit }, index) => (
                        <Fragment key={index}>
                            {' '}
                            <button type="button" title={title}
                                className="inline-flex min-w-0 max-w-full items-center rounded-full border border-gray-600 bg-gray-700 px-2 py-0.5 align-baseline text-xs font-normal leading-4 text-gray-300 hover:border-gray-400 hover:bg-gray-600 hover:text-white transition-colors cursor-pointer"
                                onClick={event => {
                                    event.stopPropagation()
                                    onCredit(credit)
                                }}>
                                <span className="min-w-0 truncate">{title}</span>
                            </button>
                        </Fragment>
                    ))}
                </div>
            </div>
            {list && onRemove && (
                <button type="button" title="从清单移除" className="absolute top-1 right-1 p-1 bg-gray-900 text-white opacity-0 group-hover:opacity-100 focus:opacity-100"
                    onClick={event => { event.stopPropagation(); onRemove() }}>
                    <X size={14} />
                </button>
            )}
        </div>
    )
}
