import type { CardType } from '../model'
import { ListPreview } from './Card'

interface RecentCardProps {
    data: CardType
    imageSrcOverride?: string
    onClick: () => void
}

export function RecentCard({ data, imageSrcOverride, onClick }: RecentCardProps) {
    if (data.type === 'list') {
        return (
            <button type="button" title={data.title} onClick={onClick}
                className="relative w-full p-0 overflow-hidden rounded-md border border-gray-700 hover:border-gray-500">
                <ListPreview list={data} imageSrcOverride={imageSrcOverride} />
                <span className="absolute bottom-0 inset-x-0 truncate bg-gray-900/90 text-teal-300 py-1 px-2">{data.title}</span>
            </button>
        )
    }
    const cover = imageSrcOverride ?? data.cover
    return (
        <button
            type="button"
            title={data.title || data.key}
            className="relative flex items-center justify-center w-full aspect-[4/3] overflow-hidden rounded-md border border-gray-700 bg-gray-200 p-0 text-sm text-gray-500 hover:border-gray-500 transition-colors cursor-pointer"
            onClick={onClick}
        >
            {cover ? <img src={cover} alt={data.key} className="absolute inset-0 object-contain w-full h-full" /> : '暂无封面'}
        </button>
    )
}
