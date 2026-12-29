import type { CardTypeItem } from '../model'

interface RecentCardProps {
    data: CardTypeItem
    imageSrcOverride?: string
    onClick: () => void
}

export function RecentCard({ data, imageSrcOverride, onClick }: RecentCardProps) {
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
