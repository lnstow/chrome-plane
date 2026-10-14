import { cardTypeIsItem, type CardType, type CardTypeItem } from './model';

export function updateItem(card: CardType, update: CardTypeItem): CardType {
    if (!cardTypeIsItem(card) || card.key !== update.key) return card;

    const info = [...card.info];
    for (const incoming of update.info) {
        const index = info.findIndex((entry) => entry.url === incoming.url);
        if (index === -1) {
            info.push(incoming);
        } else {
            info[index] = incoming;
        }
    }

    const updated: CardTypeItem = {
        ...card,
        title: update.title.trim() ? update.title : card.title,
        cover: update.cover.trim() ? update.cover : card.cover,
        updateDate: update.updateDate.trim() ? update.updateDate : card.updateDate,
        updateCount: card.updateCount + update.updateCount,
        info,
    };
    return updated;
}
