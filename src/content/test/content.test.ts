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

                expect(records).toStrictEqual(expected);
            } finally {
                await window.happyDOM.close();
            }
        });
    }
});

async function parse(html: string, url: string) {
    const window = new Window({ url });
    try {
        const doc = new window.DOMParser().parseFromString(html, 'text/html');
        return parsePage(doc as unknown as Document, url);
    } finally {
        await window.happyDOM.close();
    }
}

test('不把姓名的局部匹配或普通标签当作别名', async () => {
    const result = await parse(`
        <div id="cleanp_audio"></div>
        <div class="entry-content"><p>RJ Code: RJ296033</p><p>CV: Non</p></div>
        <p class="post-tags"><a href="/tag/sakurane/">Sakurane Non 【桜音のん】</a></p>
    `, 'https://japaneseasmr.com/123/');
    expect(result).toMatchObject({ cv: [{ name: 'Non' }] });
    if (!Array.isArray(result)) expect(result?.cv?.[0].url).toBeUndefined();
});

const onlineCredits = `
    <div class="text-subtitle1"><span class="text-grey">ヤドナーズcafe</span></div>
    <div class="bg-teal"><div class="q-chip__content">桜音のん</div></div>
    <div class="q-img"><img src="/cover.jpg"></div>
`;

test('ASMR Online 列表与详情使用同一署名入口，忽略相似作品', async () => {
    const work = { rj: 'RJ296033', source: { siteId: 'asmrOne', url: 'https://asmr.one/work/RJ296033' },
        title: '作品', cover: 'https://asmr.one/cover.jpg',
        cv: [{ name: '桜音のん', url: 'https://asmr.one/works?keyword=' + encodeURIComponent('$va:桜音のん$') }],
        circle: [{ name: 'ヤドナーズcafe', url: 'https://asmr.one/works?keyword=' + encodeURIComponent('$circle:ヤドナーズcafe$') }],
    };
    const card = `<div class="q-card"><a href="/work/RJ296033"></a>
        <div class="text-h6"><a href="/work/RJ296033">作品</a></div>${onlineCredits}</div>`;
    const page = `<main class="q-page"><div id="RJ296033">${card}</div></main>${card.replaceAll('296033', '123456')}`;
    expect(await parse(page, 'https://asmr.one/works?keyword=rj296033')).toEqual([work]);
    expect(await parse(`<div class="row"><h1 class="text-h6">作品</h1>${onlineCredits}</div>${card}`, work.source.url)).toEqual(work);
    expect(await parse('<div id="q-app"></div>', 'https://asmr.one/works')).toBeUndefined();
    expect(await parse('<div class="q-page"><div class="text-h6">END</div></div>', 'https://asmr.one/works')).toEqual([]);
});

test('ASMR+18 从链接提取 RJ，详情不引入编剧和题材标签', async () => {
    const url = 'https://asmr18.fans/boys/rj296033/';
    const source = { siteId: 'asmr18', url };
    expect(await parse(`<div id="main"><div class="post-list"><a href="/boys/rj296033/">
        <div class="post-list-image"><img src="/cover.jpg"></div><span>作品</span></a></div></div>`,
        'https://asmr18.fans/?s=rj296033')).toEqual([{ rj: 'RJ296033', title: '作品', cover: 'https://asmr18.fans/cover.jpg', source }]);
    expect(await parse(`<div id="post-data"><h1>作品</h1><video poster="/cover.jpg"></video>
        <div id="post-category"><a href="/boys/" rel="tag">男子向け</a></div>
        <div id="post-tag"><a href="/cv/1/" rel="tag">桜音のん</a><a href="/circle/2/" rel="tag">社团</a>
        <a href="/scenario/1/" rel="tag">桜音のん</a><a href="/genre/2/" rel="tag">ASMR</a></div></div>`, url))
        .toEqual({ source, rj: 'RJ296033', title: '作品', cover: 'https://asmr18.fans/cover.jpg',
            cv: [{ name: '桜音のん', url: 'https://asmr18.fans/cv/1/' }],
            circle: [{ name: '社团', url: 'https://asmr18.fans/circle/2/' }],
        });
});
