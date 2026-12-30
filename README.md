# Plane

Plane 是一个聚合多个 ASMR 网站的 Chrome 扩展。左侧按站点浏览作品，右侧保留用户主动加入的作品和访问过的列表。同一部作品只记录一次，切换网站后仍可使用该站的详情和列表入口。

**项目仍在开发中，不考虑旧数据迁移。** 已接入 JapaneseASMR、ASMR Online 和 ASMR+18 的列表与详情解析。作品、列表和清单顺序保存在扩展本地的 IndexedDB 中，当前浏览页和悬浮窗口只保留在内存里。

## 界面与操作

- **左侧浏览区**的主页 Tab 依次为 JapaneseASMR、ASMR+18、ASMR Online。ASMR+18 从 [boys 分类页](https://asmr18.fans/boys/) 开始浏览，搜索仍覆盖全站。提交搜索或点击声优、社团会打开列表浮窗，保留左侧当前页和滚动位置。通过「+」手动添加的链接仍在左侧打开新 Tab。
- **切换 Tab** 时保留已有结果、当前页码和滚动位置，进行中的请求可继续完成。每个 Tab 首次访问时加载，搜索框旁的刷新按钮可以重新加载当前列表的第一页。
- **右侧清单**混排作品（Item）和列表（List）。点击作品打开详情浮窗，点击列表或作品上的声优、社团打开列表浮窗，左侧 Tab 保持原样。列表浮窗和左侧共用三列卡片、跳页和滚动加载，点击浮窗中的作品也可加入清单。
- **最近观看**展示可恢复的详情和列表浮窗，按窗口最近使用顺序排列。恢复窗口保留原有页面和滚动位置。置顶、最小化和关闭窗口均独立于清单排序。

Item 沿用现有封面卡片，封面下依次显示 **RJ 号、社团（Circle）、声优（CV）**。点击 RJ 号复制编号。List 用最多三张堆叠预览图和标题展示。左右两侧默认每行三张卡片。

### 清单排序与观看计数

**加入清单时置顶，从清单打开时原位保留。** 加入已有对象时，将原卡片移到顶部，其余卡片的相对顺序不变。解析结果只补充数据，不触发加入操作。

| 操作 | 页面行为 | 清单变化 | 观看次数 |
| --- | --- | --- | --- |
| 点击左侧或列表浮窗里的 Item 封面 | 记录作品，暂不打开详情 | 新增或移到顶部 | 不变 |
| 点击右侧清单的 Item 封面 | 打开详情或恢复已有窗口 | 原位保留 | 加 1 |
| 点击右侧清单的 List 卡片 | 打开或恢复对应列表浮窗 | 原位保留 | 不变 |
| 点击 Item 上的 CV 或 Circle | 打开或恢复对应列表浮窗 | 对应 List 新增或移到顶部，Item 不参与此次排序 | 不变 |
| 通过「+」手动添加列表链接且成功获得结果 | 在左侧显示列表 | 对应 List 新增或移到顶部 | 不变 |
| 主动提交搜索且成功获得结果 | 在列表浮窗显示结果 | 搜索 List 新增或移到顶部 | 不变 |
| 切换网站主页、翻页、滚动加载、收到解析结果 | 展示或补全数据 | 不加入、不重排 | 不变 |
| 通过「最近观看」恢复窗口、聚焦或刷新 iframe | 操作已有窗口 | 不重排 | 不变 |

只有从右侧清单点击 Item 打开详情时，才同时更新 `lastViewedAt` 和 `viewCount`。新作品初始次数为 0，观看时间为空。一次点击计一次，复用已有窗口也计一次，iframe 重复上报不重复计数。点击 RJ、CV、Circle 时不触发外层卡片的点击行为。

假设清单从上到下为 `[作品甲, 列表乙, 作品丙]`，丙尚未观看。从清单打开丙，再打开乙，顺序仍为 `[作品甲, 列表乙, 作品丙]`。随后在左侧再次点击丙，顺序变为 `[作品丙, 作品甲, 列表乙]`，丙的观看次数仍为 1。

### 打开哪个网站

- **Item 和跨站 List** 优先使用当前顶部 Tab 所属网站的链接。在列表浮窗内继续点击声优或社团时，优先使用该窗口所属的网站。当前站没有入口时，只有一个可用来源就直接打开，有多个则让用户选择。
- **普通 List** 始终使用自身的站点和 URL。即使当前 Tab 已切到 B 站，点击 A 站的搜索卡片仍打开 A 站的结果。
- **暂时没有链接的 CV 或社团** 可以先创建 List、记录名称并加入清单。暂时无法跳转，等后续列表或用户主动打开的详情补齐链接。不要猜测 URL 或自动请求详情。

## 列表与搜索

| List 类型 | 身份与来源 | 示例 |
| --- | --- | --- |
| `cv` | 稳定的全局 ID，可有多个站点入口和别名 | 桜音のん |
| `circle` | 稳定的全局 ID，可有多个站点入口和别名 | ヤドナーズcafe |
| `site` | 站点 ID 与规范化列表 URL 共同确定，只有一个入口 | 搜索结果、系列页、排行榜 |

**搜索先按普通单站列表处理。** A 站和 B 站搜索「温柔」会产生两张独立的卡片。保留关键词、筛选和排序条件，排除分页参数。重复提交同一搜索时复用已有浮窗并重新请求第一页，成功获得结果后将原卡片置顶。从右侧恢复该浮窗时保留滚动位置和清单顺序。请求失败或没有结果时不新增搜索记录。

List 首次创建时可用关联作品的封面作为预览。新开或刷新列表时，第一页成功返回后取前三张有效封面替换预览，不足三张就使用实际数量。跨站 List 共用一组预览，反映最近打开的来源。从卡片恢复已有浮窗时，用该窗口缓存的第一页更新预览，无需重新请求。切换 Tab、后续翻页、请求失败或没有可用图片时保留原预览。保存预览图无需保存对应作品。

## 数据模型

作品、列表和清单顺序分开管理。下列 TypeScript 展示主要字段，完整定义见 [src/model.ts](src/model.ts)。

```ts
interface Source {
    siteId: string
    url: string
}

interface CardTypeItem {
    type: 'item'
    key: string                // 标准化的 RJ 号
    title: string
    cover: string
    circle: string[]           // Circle List 的 key
    cv: string[]               // CV List 的 key
    sources: Source[]          // 各站作品详情入口
    lastViewedAt?: number
    viewCount: number
}

interface ListBase {
    type: 'list'
    key: string
    title: string              // 当前首选显示名
    previewImgs: string[]
}

interface CrossSiteList extends ListBase {
    kind: 'cv' | 'circle'
    aliases: string[]
    sources: Source[]          // 各站列表入口，可暂时为空
}

interface SiteList extends ListBase {
    kind: 'site'
    source: Source
}

type CardTypeList = CrossSiteList | SiteList
type CardType = CardTypeItem | CardTypeList

type HistoryEntry = Pick<CardType, 'type' | 'key'>
```

- `items` 按 RJ 号保存已加入清单的作品。未加入的作品仅用于当前页面展示，不长期保存。
- `lists` 保存可复用的列表对象。记录一部作品时可以创建关联的 CV 和 Circle List，但这些 List 不会随作品自动加入清单。单独移除一张 List 卡片时，仍被作品引用的名称和链接需要保留。
- `history` 是按 `(type, key)` 去重的 `HistoryEntry[]`。数组顺序就是展示顺序，加入时移除已有引用，再插到数组头部。整个数组在 IndexedDB 中存为一条记录，恢复时直接使用原顺序，不需要时间戳。
- `siteId` 是稳定的站点标识，与某次打开的 Tab ID 分开。Item 的来源指向详情页，List 的来源指向列表页。站点适配器负责解析链接和生成分页地址。
- 这版 Item 只关联社团和声优，不记录题材、编剧、插画、系列等普通标签。这类页面可作为独立的单站列表访问。普通列表无需 `category`，来源无需 `role`。

## 解析与跨站合并

### 列表和详情各自提供什么

站点解析器只上报当前页面能确定的信息。列表返回 `ParsedItem[]`，详情返回一个 `ParsedItem`。一次解析可以缺少标题、封面、署名或署名链接，不能用空值覆盖已知数据。

```ts
interface ParsedName {
    name: string
    aliases?: string[]         // 页面明确给出的对应名称
    url?: string               // 当前站点的列表入口
}

interface ParsedItem {
    rj: string
    source: Source             // 当前作品在该站的详情入口
    title?: string
    cover?: string
    circle?: ParsedName[]
    cv?: ParsedName[]
}
```

1. **浏览列表。** 已确认三个目标站点的列表均能取得 RJ 号。统一大写并保留数字部分的前导零。按 RJ 查找已有作品，命中就补充该站详情入口、社团、声优及相应链接。未命中时只作临时展示，可查询已确认的别名。
2. **首次加入作品。** 固定当时的标题和封面，后续切站或重新解析都不替换已有值。首次缺失的字段允许在取得有效值时补齐一次。
3. **主动打开详情。** 只在用户打开详情时解析更完整的信息，不为列表中缺少字段的作品后台加载详情。详情结果按 RJ 补全已有作品，保留其他站点的数据。再次收到简略列表也不能丢失日文名或链接。
4. **展示与更新。** 站点来源按站点和规范化链接去重，作品按 List 的 key 引用 CV、Circle。左右卡片读取同一份作品和列表数据，重复解析同一页面不会增加引用、改变清单位置或增加观看次数。

### 日文名与别名

- CV 和 Circle 分开匹配。优先使用已确认的站点链接和别名，匹配前统一大小写、空格和全半角。优先显示日文名，暂时只有罗马字时直接显示原名。
- 对 JapaneseASMR，可将 CV 行中的完整姓名与详情底部的双语标签匹配。例如 `Sakurane Non 【桜音のん】` 明确给出了两个名称的对应关系。保存日文名、罗马字别名和该站链接，所有站点、所有作品均可复用。
- 多位 CV 的排列顺序、字符串局部重合或同一 RJ 下的共同出现，都不足以单独确认别名。有歧义时保留各自记录，等待明确证据。
- 如果两个名称已分别创建 List，确认对应关系后合并别名和来源，统一作品引用并去重。清单中如有两张对应卡片，保留原来靠前的位置，合并本身不置顶。

### 跨站示例 · RJ296033

| 步骤 | 预期结果 |
| --- | --- |
| 在 A 站列表点击作品 | 记录作品、A 站详情链接、社团「ヤドナーズcafe」和声优「Sakurane Non」。右侧新增一张 Item，观看次数为 0。 |
| 从右侧打开 A 站详情 | 观看次数变为 1。根据双语标签确认「桜音のん」，保留罗马字别名并补齐 A 站声优链接。 |
| 在 B 站列表遇到相同 RJ | 自动补充 B 站详情和列表链接。复用原作品和声优，标题、封面、顺序、计数不变。 |
| 在 C 站列表遇到相同 RJ | 即使卡片缺少 CV 和社团，也能通过 RJ 展示已知资料。只补充能取得的字段。 |
| 在 C 站 Tab 从清单打开该 Item | 打开 C 站详情，观看次数变为 2，补齐 C 站声优和社团链接。 |
| 点击声优名，再从清单打开该声优 List | 第一次操作把声优 List 放在顶部，第二次原位打开。两次成功加载第一页都会刷新预览，作品观看次数仍为 2。 |

## 开发与现有实现

Chrome Extension Manifest V3，使用 Bun、Vite、React、TypeScript 和 UnoCSS。扩展主页与 iframe 通过 `window.postMessage` 通信。

首次本地运行时依次执行 `bun install` 和 `bun run build`。在 `chrome://extensions` 开启开发者模式，选择「加载已解压的扩展程序」，指向包含 [manifest.json](manifest.json) 的项目根目录。修改 manifest 或内容脚本后，重新加载扩展并重新打开扩展主页。

| 命令 | 用途 |
| --- | --- |
| `bun install` | 安装依赖 |
| `bun run dev` | 监听并构建扩展主页和内容脚本 |
| `bun run build` | 类型检查并构建扩展 |
| `bun test` | 验证 Tab 切换、浮窗恢复、三站解析、别名合并、清单顺序、预览和观看计数 |

- [src/App.tsx](src/App.tsx) 管理网站 Tab、卡片、清单和悬浮窗口。[src/api.ts](src/api.ts) 在对应列表容器内创建后台 iframe 获取列表，详情由用户打开的观看窗口上报。
- [src/content/index.ts](src/content/index.ts) 负责就绪通知和解析消息。`PLANE_RECV_LIST` 返回对应请求的列表，`PLANE_RECV_ITEM` 上报详情。空列表也要返回，无法识别的页面不应伪装成空结果。
- [src/sites.ts](src/sites.ts) 定义站点、搜索、分页与规范化地址。[src/content/sites/index.ts](src/content/sites/index.ts) 选择 [JapaneseASMR](src/content/sites/japaneseasmr.ts)、[ASMR Online](src/content/sites/asmr-one.ts) 或 [ASMR+18](src/content/sites/asmr18.ts) 解析器。新增站点时同步更新 [manifest.json](manifest.json) 并补充[测试样例](src/content/test/)。
- [asmr-one-frame.js](asmr-one-frame.js) 只在扩展嵌入的 ASMR Online 列表页生效。该站的懒加载组件依赖观察区域的边界信息，跨域 iframe 中默认边界为空。适配脚本将默认观察区域限定为 iframe 自身的文档。
- 根目录的 `content.js` 由 Bun 从内容脚本入口生成，格式为 IIFE，由 manifest 直接加载。修改源码后重新构建，不直接编辑生成文件。
- [src/item-merge.ts](src/item-merge.ts) 处理作品补全、别名合并和清单操作。[src/storage.ts](src/storage.ts) 在同一事务中写入变化的对象和清单顺序。[src/use-explorer.ts](src/use-explorer.ts) 管理左侧 Tab 的切换和刷新。[ListPanel](src/components/ListPanel.tsx) 分别维护每个 Tab 和浮窗的列表、分页、预览和请求，关闭时取消未完成的请求。
- [悬浮窗口](src/components/FloatingViewer.tsx) 支持拖动、缩放、刷新、最小化和复制标题栏 URL。同一 URL 复用窗口，置顶时只改变 `z-index`，避免重新加载页面。详情和列表共用 20 个窗口名额，超出上限时回收最久未使用的窗口。
