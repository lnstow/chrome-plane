/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { parsePage } from '../sites';
import japaneseasmrList1Html from './japaneseasmr-list1.html' with { type: 'text' };
import japaneseasmrList1Expected from './japaneseasmr-list1.json';
import japaneseasmrItem1Html from './japaneseasmr-item1.html' with { type: 'text' };
import japaneseasmrItem1Expected from './japaneseasmr-item1.json';
import japaneseasmrItem2Html from './japaneseasmr-item2.html' with { type: 'text' };
import japaneseasmrItem2Expected from './japaneseasmr-item2.json';

const cases = [
    {
        url: 'https://japaneseasmr.com',
        html: japaneseasmrList1Html,
        expected: japaneseasmrList1Expected,
    },
    {
        url: 'https://japaneseasmr.com/56871/',
        html: japaneseasmrItem1Html,
        expected: japaneseasmrItem1Expected,
    },
    {
        url: 'https://japaneseasmr.com/151343/',
        html: japaneseasmrItem2Html,
        expected: japaneseasmrItem2Expected,
    },
];

describe('JapaneseASMR 页面解析', () => {
    for (const { url, html, expected } of cases) {
        test(url, async () => {
            const window = new Window({ url });
            try {
                const doc = new window.DOMParser().parseFromString(html as unknown as string, 'text/html');
                const records = parsePage(doc as unknown as Document, url);

                // 忽略更新信息，其余字段及记录顺序必须与样例完全匹配。
                // for (const record of Array.isArray(records) ? records : records ? [records] : []) {
                //     expect(record.updateDate).toBe(dateStr());
                //     expect(record.updateCount).toBe(1);
                // }
                const comparableRecord = (record: object) => {
                    const comparable: Record<string, unknown> = { ...record };
                    delete comparable.updateDate;
                    delete comparable.updateCount;
                    return comparable;
                };
                const actual = Array.isArray(records) ? records.map(comparableRecord) : records && comparableRecord(records);
                expect(actual).toStrictEqual(expected);
            } finally {
                await window.happyDOM.close();
            }
        });
    }
});
