"use client";
import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

// 计费策略管理：产品下按量计费项的价格与折扣设置
export type StrategyDiscountField = "officialDiscount" | "vipDiscount" | "svipDiscount" | "innerDiscount";
export type StrategyItem = {
    id: number;
    name: string;
    tagName: string;
    tagValue: string;
    identifier: string;
    cycle: string;
    unit: string;
    officialPrice: number;
    costPrice: number;
    officialDiscount: number;
    vipDiscount: number;
    svipDiscount: number;
    innerDiscount: number;
    showOnPricing: boolean;
    // 当前折扣配置的生效时间
    effectiveTime?: string;
    createTime: string;
    updateTime: string;
};
export type StrategyProduct = { id: number; product: string; createTime: string; updateTime: string };

const DISCOUNT_COLUMNS: { field: StrategyDiscountField; label: string }[] = [
    { field: "officialDiscount", label: "官方折扣（折）" },
    { field: "vipDiscount", label: "VIP折扣（折）" },
    { field: "svipDiscount", label: "SVIP折扣（折）" },
    { field: "innerDiscount", label: "内部折扣（折）" },
];
const CYCLES = ["小时", "天", "月"];
const UNITS = ["1次", "1个", "1小时", "1GB", "1百万tokens"];
const RULES = ["用量求和", "用量最大值", "用量平均值"];

// 已创建的计费项（计费项库），计费策略中只能从这里选择
type CatalogItem = { identifier: string; name: string; unit: string; rule: string };
const BASE_CATALOG: CatalogItem[] = [
    { name: "[模型][图像生成大模型]openai/gpt-image-2-cpr[输出]", identifier: "api_t_s_2086996351845302272", unit: "1百万tokens", rule: "用量求和" },
    { name: "[模型][图像生成大模型]openai/gpt-image-2-cpr[输入]", identifier: "api_t_s_2086996351847337984", unit: "1百万tokens", rule: "用量求和" },
    { name: "[模型][图像生成大模型]openai/gpt-image-2-cpr[输出]", identifier: "api_t_s_2086797278810525696", unit: "1百万tokens", rule: "用量求和" },
    { name: "[模型][图像生成大模型]openai/gpt-image-2-cpr[输入]", identifier: "api_t_s_2086797278813589504", unit: "1百万tokens", rule: "用量求和" },
    { name: "[模型][图像生成大模型]openai/gpt-image-2-cpr[输出]", identifier: "api_t_s_2086797146455752704", unit: "1百万tokens", rule: "用量求和" },
    { name: "[模型][图像生成大模型]openai/gpt-image-2-cpr[输入]", identifier: "api_t_s_2086797146456440832", unit: "1百万tokens", rule: "用量求和" },
    { name: "[模型][大语言模型]qwen/qwen3.5-27b[输出_256k以上]", identifier: "api_t_s_2077740649305456640", unit: "1百万tokens", rule: "用量求和" },
    { name: "[模型][大语言模型]qwen/qwen3.5-27b[输入_256k以上]", identifier: "api_t_s_2077740649305079808", unit: "1百万tokens", rule: "用量求和" },
    { name: "tavily_credits", identifier: "tavily_credits", unit: "1个", rule: "用量求和" },
];
// 第二步：为选中计费项设置的价格与折扣（字符串，提交时校验）
// discountSource：折扣方式（遵循产品折扣 / 遵循分组折扣 / 单独设置折扣）；discountGroup：遵循分组折扣时选中的分组
type PriceForm = Record<"officialPrice" | "costPrice" | StrategyDiscountField, string> & {
    cycle: string; showOnPricing: boolean; pricingMode: "single" | "tier";
    discountSource: DiscountSource; discountGroup: string;
    // 编辑计费项时的生效时间及其最早可选时刻
    effectiveTime?: string; effectiveMin?: string;
};
// preset：第二步折扣方式的默认选项（折扣配置各模块下添加时预选对应方式）；onAdded：添加成功后的回调
// editItem：编辑已有计费项时直接打开第二步，确定后更新该计费项
// lockSource：从折扣配置的产品折扣 / 分组折扣 / 单独设置折扣模块打开时，第二步折扣方式锁定为对应方式，不可切换
type Picker = { step: 1 | 2; keyword: string; selected: string[]; prices: Record<string, PriceForm>; preset?: DiscountAssignment; onAdded?: (added: StrategyItem[]) => void; editItem?: StrategyItem; lockSource?: boolean };
export type OpenAddOptions = { preset?: DiscountAssignment; onAdded?: (added: StrategyItem[]) => void };
const PRICE_KEYS: ("officialPrice" | "costPrice" | StrategyDiscountField)[] = ["officialPrice", "costPrice", "officialDiscount", "vipDiscount", "svipDiscount", "innerDiscount"];
const priceInvalid = (pf: PriceForm, key: (typeof PRICE_KEYS)[number]) =>
    key === "officialPrice" || key === "costPrice" ? parsePriceStr(pf[key]) : parseDiscountStr(pf[key]);
function parsePriceStr(v: string) { return !/^\d+(\.\d{1,4})?$/.test(v.trim()); }
function parseDiscountStr(v: string) { if (!/^\d+(\.\d{1,2})?$/.test(v.trim())) return true; const n = Number(v); return !(n > 0 && n <= 10); }

const StepBar = ({ step }: { step: 1 | 2 }) => (
    <div className="flex items-center justify-center mb-5 text-sm">
        {(["选择计费项", "设置价格与折扣"] as const).map((label, i) => {
            const n = i + 1;
            const active = step >= n;
            return (
                <React.Fragment key={label}>
                    {i > 0 && <div className={`w-24 h-px mx-3 ${active ? "bg-[#0f73f6]" : "bg-gray-300"}`} />}
                    <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 flex items-center justify-center rounded-full text-xs ${active ? "bg-[#0f73f6] text-white" : "border border-gray-300 text-gray-400"}`}>{n}</span>
                        <span className={step === n ? "text-gray-900 font-medium" : "text-gray-400"}>{label}</span>
                    </div>
                </React.Fragment>
            );
        })}
    </div>
);

const pad = (n: number) => String(n).padStart(2, "0");
const formatTime = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
// 生效时间：datetime-local 取值格式 YYYY-MM-DDTHH:mm，默认当前时刻，不早于打开弹框的时刻
const toLocalInput = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const effectiveTimeErr = (value: string, min: string) => {
    if (!value) return "请选择生效时间";
    if (value < min) return "生效时间不能早于当前时间";
    return "";
};
const formatEffective = (value: string) => `${value.replace("T", " ")}:00`;
const EffectiveTimeTip = ({ compact = false, danger = false }: { compact?: boolean; danger?: boolean }) => {
    const [tipOpen, setTipOpen] = useState(false);
    const [tipPosition, setTipPosition] = useState<{ top: number; left: number; width: number } | null>(null);
    const tipButtonRef = useRef<HTMLButtonElement>(null);
    const tipRef = useRef<HTMLDivElement>(null);
    const tipId = useId();
    const positionTip = useCallback(() => {
        const anchor = tipButtonRef.current;
        const tip = tipRef.current;
        if (!anchor || !tip) return;

        const margin = 16;
        const gap = 8;
        const anchorRect = anchor.getBoundingClientRect();
        const width = Math.min(520, window.innerWidth - margin * 2);

        // 按最终宽度测量高度，空间不足时向上展示
        tip.style.width = `${width}px`;
        const tipHeight = tip.getBoundingClientRect().height;
        const left = Math.min(Math.max(margin, anchorRect.left), window.innerWidth - width - margin);
        let top = anchorRect.bottom + gap;
        if (top + tipHeight > window.innerHeight - margin) {
            top = Math.max(margin, anchorRect.top - gap - tipHeight);
        }
        setTipPosition({ top, left, width });
    }, []);

    useEffect(() => {
        if (!tipOpen) return;
        positionTip();
        window.addEventListener("resize", positionTip);
        window.addEventListener("scroll", positionTip, true);
        return () => {
            window.removeEventListener("resize", positionTip);
            window.removeEventListener("scroll", positionTip, true);
        };
    }, [positionTip, tipOpen]);

    return (
        <>
            <button
                ref={tipButtonRef}
                type="button"
                title="生效时间说明"
                aria-label="生效时间说明"
                aria-expanded={tipOpen}
                aria-describedby={tipOpen ? tipId : undefined}
                onClick={() => {
                    setTipPosition(null);
                    setTipOpen(open => !open);
                }}
                className={compact
                    ? `flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full focus:outline-none ${danger ? "text-red-500 hover:bg-red-50" : "text-gray-400 hover:bg-blue-50 hover:text-[#0f73f6]"}`
                    : "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-blue-50 hover:text-[#0f73f6] focus:outline-none focus:ring-2 focus:ring-blue-200"}
            >
                <svg className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="9" strokeWidth={2} />
                    <path strokeLinecap="round" strokeWidth={2} d="M12 10.8v5M12 7.5v.1" />
                </svg>
            </button>
            {tipOpen && createPortal(
                <div
                    ref={tipRef}
                    id={tipId}
                    role="tooltip"
                    style={{
                        top: tipPosition?.top ?? 0,
                        left: tipPosition?.left ?? 0,
                        width: tipPosition?.width ?? 520,
                        visibility: tipPosition ? "visible" : "hidden",
                    }}
                    className="fixed z-[100] max-h-[calc(100vh-32px)] overflow-y-auto rounded-md border border-blue-100 bg-blue-50 px-4 py-3 text-[12px] leading-5 text-gray-700 shadow-lg"
                >
                    <p className="mb-2 font-medium text-gray-900">修改在生效时间对应的账期生效。</p>
                    <p className="mb-2">比如，生效时间为：2026.12.12 12:12:12，</p>
                    <ol className="space-y-1.5">
                        <li>1. 如果，当前计费项按小时出账，那么，2026.12.12 12:00-13:00及之后账期的按照新的配置计算，之前账期还是按照原配置计算；</li>
                        <li>2. 如果，当前计费项按天出账，那么，2026.12.12 及之后账期的按照新的配置计算，之前账期还是按照原配置计算；</li>
                        <li>3. 如果，当前计费项按月出账，那么，2026.12 及之后账期的按照新的配置计算，之前账期还是按照原配置计算。</li>
                    </ol>
                </div>,
                document.body,
            )}
        </>
    );
};
const EffectiveTimeHint = ({ current, pending, danger = false, showTip = false }: { current: string; pending?: string; danger?: boolean; showTip?: boolean }) => (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] leading-4">
        <span className="inline-flex items-center gap-1">
            <span className={danger ? "text-red-500" : "text-gray-500"}>当前配置生效时间：{current}</span>
            {showTip && <EffectiveTimeTip compact danger={danger} />}
        </span>
        {pending && <span className={danger ? "text-red-500" : "text-amber-600"}>待生效配置：{pending}</span>}
    </div>
);
const EffectiveTimeField = ({ value, min, onChange, labelCls }: { value: string; min: string; onChange: (v: string) => void; labelCls?: string }) => {
    const err = effectiveTimeErr(value, min);
    const input = (
        <div>
            <div className="flex items-center gap-2">
                <input
                    type="datetime-local"
                    value={value}
                    min={min}
                    onChange={(e) => onChange(e.target.value)}
                    className={`h-8 w-[220px] px-2.5 border rounded text-sm bg-white focus:outline-none ${err ? "border-red-500" : "border-gray-300 focus:border-[#0f73f6]"}`}
                />
                <EffectiveTimeTip />
            </div>
            {err && <div className="mt-1 text-xs text-red-500">{err}</div>}
        </div>
    );
    // labelCls 存在时使用抽屉内的左右布局，否则使用弹窗内的上下布局
    return labelCls ? (
        <div className="flex items-start">
            <span className={labelCls}><span className="text-red-500 mr-0.5">*</span>生效时间：</span>
            {input}
        </div>
    ) : (
        <div>
            <label className="block mb-1.5 text-sm text-gray-700"><span className="text-red-500 mr-0.5">*</span>生效时间</label>
            {input}
        </div>
    );
};
export const getProductSign = (product: string) => product.match(/[（(]([^）)]+)[）)]/)?.[1] || "product";

// 折扣：0 < 折扣 ≤ 10，最多两位小数；不合法返回 null
const parseDiscount = (v: string): number | null => {
    if (!/^\d+(\.\d{1,2})?$/.test(v.trim())) return null;
    const n = Number(v);
    return n > 0 && n <= 10 ? n : null;
};
// 价格：≥ 0，最多四位小数
const parsePrice = (v: string): number | null => {
    if (!/^\d+(\.\d{1,4})?$/.test(v.trim())) return null;
    return Number(v);
};

// 生成某产品的模拟计费项
export const genStrategyItems = (p: StrategyProduct): StrategyItem[] => {
    const sign = getProductSign(p.product);
    const count = 8 + (p.id % 7);
    const prices = [0.1, 0.1, 0.1, 0.5, 0.5, 1, 2.5];
    const tags: [string, string][] = [["默认", "默认"], ["默认", "默认"], ["默认", "默认"], ["地域", "华北"], ["地域", "华东"]];
    return Array.from({ length: count }, (_, i) => {
        const seed = p.id * 31 + i * 17;
        const ts = 1716353111 + p.id * 100003 + i * 1123267;
        const officialPrice = prices[i % prices.length];
        const discounted = i < 3;
        const [tagName, tagValue] = tags[seed % tags.length];
        const updateTime = formatTime(new Date(2026, 9, 21, 20, 36, 43 - (i % 3) * 20));
        return {
            id: i + 1,
            name: `${sign}_调用量_${ts}`,
            tagName,
            tagValue,
            identifier: `${sign}_${ts}`,
            cycle: i < 5 ? "小时" : CYCLES[seed % CYCLES.length],
            unit: i < 5 ? "1次" : UNITS[seed % UNITS.length],
            officialPrice,
            costPrice: Number((officialPrice * [0.5, 0.6, 1][i % 3]).toFixed(2)),
            officialDiscount: discounted ? 9 : 10,
            vipDiscount: discounted ? 7 : 10,
            svipDiscount: discounted ? 6 : 10,
            innerDiscount: discounted ? 5.1 : 10,
            showOnPricing: seed % 5 !== 4,
            effectiveTime: updateTime,
            createTime: formatTime(new Date(2024, 4, 22 + i * 4, 10 + (i % 8), (seed * 7) % 60, (seed * 13) % 60)),
            updateTime,
        };
    });
};

const EditIcon = () => (
    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
);
const ArrowIcon = ({ d, className = "w-3.5 h-3.5" }: { d: string; className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} /></svg>
);

const Drawer = ({ title, width, onClose, footer, children }: {
    title: string; width: string; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode;
}) => (
    <div className="fixed inset-0 z-50 bg-black/40">
        <div className="absolute top-0 right-0 h-full bg-white shadow-2xl flex flex-col" style={{ width }}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0">
                <span className="text-base font-medium text-gray-900">{title}</span>
                <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><ArrowIcon d="M6 18L18 6M6 6l12 12" className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-auto px-6 py-5">{children}</div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-200 flex-shrink-0">{footer}</div>
        </div>
    </div>
);

const Modal = ({ title, width, onClose, onOk, okDisabled, okText = "确定", danger, footer, children }: {
    title: string; width: number; onClose: () => void; onOk: () => void; okDisabled?: boolean; okText?: string; danger?: boolean; footer?: React.ReactNode; children: React.ReactNode;
}) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
        <div className="bg-white rounded-lg shadow-xl max-h-[90vh] flex flex-col" style={{ width }}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
                <span className="text-base font-medium text-gray-900">{title}</span>
                <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><ArrowIcon d="M6 18L18 6M6 6l12 12" className="w-4 h-4" /></button>
            </div>
            <div className="px-6 py-5 overflow-auto">{children}</div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-200">
                {footer ?? (
                    <>
                        <button onClick={onClose} className="h-8 px-4 rounded border border-gray-300 text-sm text-gray-700 hover:border-[#0f73f6] hover:text-[#0f73f6]">取消</button>
                        <button
                            onClick={onOk}
                            disabled={okDisabled}
                            className={`h-8 px-4 rounded text-sm text-white disabled:opacity-50 disabled:cursor-not-allowed ${danger ? "bg-red-500 hover:bg-red-600" : "bg-[#0f73f6] hover:bg-blue-700"}`}
                        >
                            {okText}
                        </button>
                    </>
                )}
            </div>
        </div>
    </div>
);

// ===== 折扣配置：计费项的折扣来源（产品折扣 / 分组折扣 / 单独设置折扣的计费项）=====
type DiscountSource = "product" | "group" | "single";
type DiscountValues = Record<StrategyDiscountField, number>;
type DiscountAssignment = { source: DiscountSource; group?: string };
const SOURCE_LABELS: Record<DiscountSource, string> = { product: "遵循产品折扣", group: "遵循分组折扣", single: "单独设置折扣" };
// 模拟数据：产品统一折扣
const PRODUCT_DISCOUNT: DiscountValues = { officialDiscount: 9.5, vipDiscount: 9, svipDiscount: 8.5, innerDiscount: 8 };
// 模拟数据：折扣分组
const DISCOUNT_GROUPS: { name: string; discount: DiscountValues }[] = [
    { name: "地域计费项分组", discount: { officialDiscount: 8.8, vipDiscount: 8, svipDiscount: 7.5, innerDiscount: 7 } },
    { name: "高用量计费项分组", discount: { officialDiscount: 9, vipDiscount: 8.5, svipDiscount: 8, innerDiscount: 6.5 } },
];
// 已单独修改过折扣（非 10 折）的计费项视为单独折扣；其余按标签/序号归入分组折扣或产品折扣
const getDiscountSource = (item: StrategyItem): DiscountAssignment => {
    if (DISCOUNT_COLUMNS.some(c => item[c.field] !== 10)) return { source: "single" };
    if (item.tagName === "地域") return { source: "group", group: DISCOUNT_GROUPS[0].name };
    if (item.id % 3 === 0) return { source: "group", group: DISCOUNT_GROUPS[1].name };
    return { source: "product" };
};
const toDiscountStrings = (d: DiscountValues): Record<StrategyDiscountField, string> => ({
    officialDiscount: String(d.officialDiscount),
    vipDiscount: String(d.vipDiscount),
    svipDiscount: String(d.svipDiscount),
    innerDiscount: String(d.innerDiscount),
});

// 折扣编辑弹窗数据：产品折扣 / 折扣分组
type DiscountEdit = { kind: "product" | "group"; name: string; original?: string; values: Record<StrategyDiscountField, string>; effectiveTime: string; effectiveMin: string };
type DiscountGroup = { name: string; discount: DiscountValues };
type SetState<T> = React.Dispatch<React.SetStateAction<T>>;
type PendingConfig =
    | { kind: "product"; values: DiscountValues; effectiveTime: string; effectiveTimestamp: number }
    | { kind: "group"; name: string; values: DiscountValues; effectiveTime: string; effectiveTimestamp: number }
    | { kind: "item"; itemId: number; patch: Partial<StrategyItem>; assignment: DiscountAssignment; effectiveTime: string; effectiveTimestamp: number };
type PendingConfigMap = Record<string, PendingConfig>;
// 折扣配置状态由详情页统一持有：按量计费项 tab 的批量设置折扣方式需要读取/修改同一份数据
type DiscountState = {
    open: Record<DiscountSource, boolean>; setOpen: SetState<Record<DiscountSource, boolean>>;
    // 产品折扣为 null 表示该产品尚未设置产品折扣
    productDiscount: DiscountValues | null; setProductDiscount: SetState<DiscountValues | null>;
    groups: DiscountGroup[]; setGroups: SetState<DiscountGroup[]>;
    // 计费项归属：手工指定优先，未指定时按折扣/标签推导
    assign: Record<number, DiscountAssignment>; setAssign: SetState<Record<number, DiscountAssignment>>;
    productEffectiveTime: string;
    groupEffectiveTimes: Record<string, string>;
    pendingConfigs: PendingConfigMap;
    scheduleProductDiscount: (values: DiscountValues, effectiveTime: string) => boolean;
    scheduleGroupDiscount: (original: string | undefined, name: string, values: DiscountValues, effectiveTime: string) => boolean;
};
const DiscountConfig = ({ items, toast, openAdd, openEdit, onTogglePricing, onRemove, state }: {
    items: StrategyItem[];
    toast: (msg: string) => void;
    // 复用“按量计费项”tab 的两步添加抽屉
    openAdd: (opts?: OpenAddOptions) => void;
    // 编辑折扣配置模块中的计费项：直接打开添加抽屉第二步；lockSource 为 true 时折扣方式锁定
    openEdit: (item: StrategyItem, lockSource?: boolean) => void;
    // 切换定价页展示 / 移除计费项：与“按量计费项”列表行为一致
    onTogglePricing: (item: StrategyItem) => void;
    onRemove: (item: StrategyItem) => void;
    state: DiscountState;
}) => {
    const {
        open, setOpen, productDiscount, groups, setGroups, assign, setAssign,
        productEffectiveTime, groupEffectiveTimes, pendingConfigs, scheduleProductDiscount, scheduleGroupDiscount,
    } = state;
    const [activeGroup, setActiveGroup] = useState(DISCOUNT_GROUPS[0]?.name ?? "");
    const [discountEdit, setDiscountEdit] = useState<DiscountEdit | null>(null);
    // 各模块独立的计费项搜索关键字（匹配计费项名称 / 标识）
    const [keywords, setKeywords] = useState<Record<DiscountSource, string>>({ product: "", group: "", single: "" });

    const list = items.map(i => ({ item: i, ...(assign[i.id] ?? getDiscountSource(i)) }));
    const filterRows = (rows: typeof list, key: DiscountSource) => {
        const kw = keywords[key].trim().toLowerCase();
        if (!kw) return rows;
        return rows.filter(r => r.item.name.toLowerCase().includes(kw) || r.item.identifier.toLowerCase().includes(kw));
    };
    const emptyTextOf = (key: DiscountSource) => (keywords[key].trim() ? "未找到匹配的计费项" : "暂无计费项");
    const searchBox = (key: DiscountSource) => (
        <div className="relative">
            <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
            </svg>
            <input
                value={keywords[key]}
                onChange={(e) => setKeywords(k => ({ ...k, [key]: e.target.value }))}
                placeholder="搜索计费项名称/标识"
                className="h-8 w-[220px] pl-8 pr-7 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f73f6]"
            />
            {keywords[key] && (
                <button
                    title="清空"
                    onClick={() => setKeywords(k => ({ ...k, [key]: "" }))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm leading-none"
                >
                    ×
                </button>
            )}
        </div>
    );
    const productRows = list.filter(r => r.source === "product");
    const groupRows = list.filter(r => r.source === "group");
    const singleRows = list.filter(r => r.source === "single");
    const rowsOfGroup = (name: string) => groupRows.filter(r => r.group === name);
    const activeGroupData = groups.find(g => g.name === activeGroup);

    const th = "px-2.5 py-3 text-left text-sm font-medium text-gray-900 align-middle whitespace-nowrap";
    const td = "px-2.5 py-3.5 text-sm text-gray-700 align-middle";
    const btn = "h-8 px-4 rounded bg-[#0f73f6] text-white text-sm hover:bg-blue-700";
    const btnGhost = "h-8 px-3 rounded border border-gray-300 text-sm text-gray-700 hover:border-[#0f73f6] hover:text-[#0f73f6]";
    const inputCls = (err?: string) => `h-8 w-full px-3 border rounded text-sm focus:outline-none ${err ? "border-red-500" : "border-gray-300 focus:border-[#0f73f6]"}`;

    const DiscountTags = ({ d }: { d: DiscountValues }) => (
        <div className="flex flex-wrap items-center gap-2">
            {DISCOUNT_COLUMNS.map(c => (
                <span key={c.field} className="px-2 py-0.5 rounded bg-blue-50 text-xs text-[#0f73f6] whitespace-nowrap">
                    {c.label.replace("（折）", "")}：{d[c.field].toFixed(2)} 折
                </span>
            ))}
        </div>
    );
    // 计费项列表：产品/分组折扣不展示折扣列（由模块统一展示）；单独设置折扣的计费项展示 4 类折扣列
    // showMeta：展示定价页展示、创建时间、更新时间列（同按量计费项列表）
    const table = (rows: typeof list, opts?: { showDiscount?: boolean; showMeta?: boolean; showItemEffectiveTime?: boolean; emptyText?: string; action?: (r: (typeof list)[number]) => React.ReactNode }) => {
        const showDiscount = !!opts?.showDiscount;
        const showMeta = !!opts?.showMeta;
        const showItemEffectiveTime = !!opts?.showItemEffectiveTime;
        const action = opts?.action;
        const cols = 6 + (showDiscount ? DISCOUNT_COLUMNS.length : 0) + (showMeta ? 3 : 0) + (action ? 1 : 0);
        return (
            <div className="overflow-x-auto border border-gray-200 rounded">
                <table className={`w-full ${showDiscount ? "min-w-[1200px]" : showMeta ? "min-w-[1150px]" : "min-w-[820px]"}`}>
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className={`${th} w-[60px]`}>序号</th>
                            <th className={th}>计费项名称</th>
                            <th className={th}>计费项标识</th>
                            <th className={th}>标签名称</th>
                            <th className={th}>出账周期</th>
                            <th className={th}>官方标准价</th>
                            {showDiscount && DISCOUNT_COLUMNS.map(c => <th key={c.field} className={th}>{c.label}</th>)}
                            {showMeta && (
                                <>
                                    <th className={th}>定价页展示</th>
                                    <th className={`${th} w-[100px]`}>创建时间</th>
                                    <th className={`${th} w-[100px]`}>更新时间</th>
                                </>
                            )}
                            {action && <th className={`${th} w-[110px]`}>操作</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length === 0 ? (
                            <tr><td colSpan={cols} className="py-10 text-center text-sm text-gray-400">{opts?.emptyText ?? "暂无计费项"}</td></tr>
                        ) : rows.map((r, idx) => (
                            <tr key={r.item.id} className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50">
                                <td className={td}>{idx + 1}</td>
                                <td className={td}>
                                    <div className="break-all">{r.item.name}</div>
                                    {showItemEffectiveTime && (
                                        <EffectiveTimeHint
                                            danger
                                            showTip
                                            current={r.item.effectiveTime ?? r.item.updateTime}
                                            pending={pendingConfigs[`item:${r.item.id}`]?.effectiveTime
                                                ? formatEffective(pendingConfigs[`item:${r.item.id}`]!.effectiveTime)
                                                : undefined}
                                        />
                                    )}
                                </td>
                                <td className={`${td} break-all`}>{r.item.identifier}</td>
                                <td className={`${td} whitespace-nowrap`}>默认</td>
                                <td className={td}>{r.item.cycle}</td>
                                <td className={`${td} whitespace-nowrap`}>¥{r.item.officialPrice} / {r.item.unit}</td>
                                {showDiscount && DISCOUNT_COLUMNS.map(c => <td key={c.field} className={`${td} whitespace-nowrap`}>{r.item[c.field].toFixed(2)}</td>)}
                                {showMeta && (
                                    <>
                                        <td className={td}>
                                            <button
                                                onClick={() => onTogglePricing(r.item)}
                                                className={`relative w-10 h-5 rounded-full transition-colors ${r.item.showOnPricing ? "bg-[#0f73f6]" : "bg-gray-300"}`}
                                            >
                                                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${r.item.showOnPricing ? "left-[22px]" : "left-0.5"}`} />
                                            </button>
                                        </td>
                                        <td className={td}>{r.item.createTime}</td>
                                        <td className={td}>{r.item.updateTime}</td>
                                    </>
                                )}
                                {action && <td className={`${td} whitespace-nowrap`}>{action(r)}</td>}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };
    const section = (key: DiscountSource, title: string, desc: string, count: number, body: React.ReactNode) => (
        <div id={`discount-section-${key}`} className="border border-gray-200 rounded scroll-mt-4">
            <button
                onClick={() => setOpen(o => ({ ...o, [key]: !o[key] }))}
                className={`w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 text-left ${open[key] ? "border-b border-gray-200 rounded-t" : "rounded"}`}
            >
                <div className="flex items-center gap-3">
                    <ArrowIcon d="M9 5l7 7-7 7" className={`w-4 h-4 text-gray-500 transition-transform ${open[key] ? "rotate-90" : ""}`} />
                    <span className="text-sm font-medium text-gray-900">{title}</span>
                    <span className="px-2 py-0.5 rounded-full bg-gray-200 text-xs text-gray-600">{count} 个计费项</span>
                    <span className="text-xs text-gray-400">{desc}</span>
                </div>
                <span className="text-xs text-[#0f73f6]">{open[key] ? "收起" : "展开"}</span>
            </button>
            {open[key] && <div className="p-4 space-y-3">{body}</div>}
        </div>
    );

    // 操作列：编辑 / 移除（同按量计费项列表）
    const rowActions = (r: (typeof list)[number]) => (
        <>
            <button onClick={() => openEdit(r.item, true)} className="text-[#0f73f6] hover:text-blue-700 mr-2">编辑</button>
            <button onClick={() => onRemove(r.item)} className="text-[#0f73f6] hover:text-blue-700">移除</button>
        </>
    );

    // ===== 编辑产品折扣 / 分组（名称 + 4 类折扣）=====
    const effectiveDefault = () => {
        const t = toLocalInput(new Date());
        return { effectiveTime: t, effectiveMin: t };
    };
    const openProductEdit = () => setDiscountEdit({
        kind: "product", name: "产品折扣",
        values: productDiscount ? toDiscountStrings(productDiscount) : { officialDiscount: "10", vipDiscount: "10", svipDiscount: "10", innerDiscount: "10" },
        ...effectiveDefault(),
    });
    const openGroupEdit = (g?: { name: string; discount: DiscountValues }) =>
        setDiscountEdit(g
            ? { kind: "group", name: g.name, original: g.name, values: toDiscountStrings(g.discount), ...effectiveDefault() }
            : { kind: "group", name: "", values: { officialDiscount: "10", vipDiscount: "10", svipDiscount: "10", innerDiscount: "10" }, ...effectiveDefault() });
    const nameErr = (() => {
        if (!discountEdit || discountEdit.kind !== "group") return "";
        const name = discountEdit.name.trim();
        if (!name) return "请输入分组名称";
        if (groups.some(g => g.name === name && g.name !== discountEdit.original)) return "分组名称已存在";
        return "";
    })();
    const editDiscountErr = !!discountEdit && (
        DISCOUNT_COLUMNS.some(c => parseDiscount(discountEdit.values[c.field]) === null)
        || !!effectiveTimeErr(discountEdit.effectiveTime, discountEdit.effectiveMin)
    );
    const saveDiscountEdit = () => {
        if (!discountEdit || nameErr || editDiscountErr) return;
        const effectiveText = `，生效时间 ${formatEffective(discountEdit.effectiveTime)}`;
        const values = {} as DiscountValues;
        DISCOUNT_COLUMNS.forEach(c => { values[c.field] = Number(discountEdit.values[c.field]); });
        if (discountEdit.kind === "product") {
            const pending = scheduleProductDiscount(values, discountEdit.effectiveTime);
            toast(pending ? `产品折扣配置已提交，将于 ${formatEffective(discountEdit.effectiveTime)} 生效` : `产品折扣已更新${effectiveText}`);
        } else {
            const name = discountEdit.name.trim();
            const pending = scheduleGroupDiscount(discountEdit.original, name, values, discountEdit.effectiveTime);
            setActiveGroup(name);
            toast(pending ? `分组折扣配置已提交，将于 ${formatEffective(discountEdit.effectiveTime)} 生效` : discountEdit.original ? `分组折扣已更新${effectiveText}` : `分组已创建${effectiveText}`);
        }
        setDiscountEdit(null);
    };
    // ===== 在当前模块下添加计费项：复用按量计费项的两步添加抽屉 =====
    // 产品折扣 / 分组折扣：第二步折扣置灰，展示产品或分组折扣；单独设置：与按量计费项完全一致
    // 第二步默认选中当前模块对应的折扣方式，计费项归属以第二步最终选择的折扣方式为准
    const openPicker = (source: DiscountSource, group?: string) => {
        if (source === "product" && !productDiscount) {
            toast("请先设置产品折扣");
            openProductEdit();
            return;
        }
        openAdd({ preset: source === "group" ? { source: "group", group } : { source } });
    };
    // 折扣编辑弹窗内的 4 类折扣输入
    const discountFields = (values: Record<StrategyDiscountField, string>, onChange: (patch: Partial<Record<StrategyDiscountField, string>>) => void) => (
        <div className="grid grid-cols-2 gap-4">
            {DISCOUNT_COLUMNS.map(c => (
                <div key={c.field}>
                    <label className="block mb-1.5 text-sm text-gray-700"><span className="text-red-500 mr-0.5">*</span>{c.label.replace("（折）", "")}</label>
                    <div className="flex items-center gap-2">
                        <input
                            value={values[c.field]}
                            onChange={(e) => onChange({ [c.field]: e.target.value })}
                            placeholder="10.00"
                            className={inputCls(values[c.field] !== "" && parseDiscount(values[c.field]) === null ? "err" : undefined)}
                        />
                        <span className="text-sm text-gray-500 whitespace-nowrap">折</span>
                    </div>
                    {values[c.field] !== "" && parseDiscount(values[c.field]) === null && <div className="mt-1 text-xs text-red-500">范围 0~10，最多 2 位小数</div>}
                </div>
            ))}
        </div>
    );

    return (
        <div className="px-5 py-4 space-y-4">
            {section("product", "产品折扣", "遵循产品统一折扣的计费项", productRows.length, (
                <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <div className="flex items-center gap-3 text-sm text-gray-700">
                                <span className="text-gray-500 whitespace-nowrap">产品折扣：</span>
                                {productDiscount ? <DiscountTags d={productDiscount} /> : <span className="text-gray-400">未设置</span>}
                                <button title="编辑产品折扣" onClick={openProductEdit} className="text-[#0f73f6] hover:text-blue-700">
                                    <EditIcon />
                                </button>
                            </div>
                            <EffectiveTimeHint
                                danger
                                current={productDiscount ? productEffectiveTime : "尚未生效"}
                                pending={pendingConfigs.product?.effectiveTime ? formatEffective(pendingConfigs.product.effectiveTime) : undefined}
                            />
                        </div>
                        <div className="flex items-center gap-3">
                            <button onClick={() => openPicker("product")} className={btn}>+ 添加计费项</button>
                            {searchBox("product")}
                        </div>
                    </div>
                    {table(filterRows(productRows, "product"), { showMeta: true, emptyText: emptyTextOf("product"), action: rowActions })}
                </>
            ))}
            {section("group", "分组折扣", "遵循所属分组折扣的计费项", groupRows.length, (
                <div className="flex items-start gap-4">
                    {/* 左侧：折扣分组 */}
                    <div className="w-[300px] flex-shrink-0 border border-gray-200 rounded overflow-hidden">
                        <div className="flex items-center justify-between px-3 py-2.5 bg-gray-50 border-b border-gray-200">
                            <span className="text-sm font-medium text-gray-900">折扣分组</span>
                            <button onClick={() => openGroupEdit()} className="text-sm text-[#0f73f6] hover:text-blue-700">+ 新建分组</button>
                        </div>
                        <div className="divide-y divide-gray-100 max-h-[420px] overflow-auto">
                            {groups.length === 0 ? (
                                <div className="py-10 text-center text-sm text-gray-400">暂无分组</div>
                            ) : groups.map(g => {
                                const active = g.name === activeGroup;
                                return (
                                    <div
                                        key={g.name}
                                        onClick={() => setActiveGroup(g.name)}
                                        className={`px-3 py-2.5 cursor-pointer ${active ? "bg-blue-50" : "hover:bg-gray-50"}`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className={`text-sm truncate ${active ? "text-[#0f73f6] font-medium" : "text-gray-900"}`}>{g.name}</span>
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                <span className="text-xs text-gray-500">{rowsOfGroup(g.name).length} 项</span>
                                                <button
                                                    title="编辑分组"
                                                    onClick={(e) => { e.stopPropagation(); openGroupEdit(g); }}
                                                    className="text-[#0f73f6] hover:text-blue-700"
                                                >
                                                    <EditIcon />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="mt-1 text-xs text-gray-500">
                                            官方 {g.discount.officialDiscount.toFixed(2)} · VIP {g.discount.vipDiscount.toFixed(2)} · SVIP {g.discount.svipDiscount.toFixed(2)} · 内部 {g.discount.innerDiscount.toFixed(2)}
                                        </div>
                                        <EffectiveTimeHint
                                            danger
                                            current={groupEffectiveTimes[g.name] ?? productEffectiveTime}
                                            pending={pendingConfigs[`group:${g.name}`]?.effectiveTime
                                                ? formatEffective(pendingConfigs[`group:${g.name}`]!.effectiveTime)
                                                : undefined}
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    {/* 右侧：选中分组下的计费项 */}
                    <div className="flex-1 min-w-0 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-700 min-w-0">
                                <span className="text-gray-500 whitespace-nowrap">分组折扣：</span>
                                {activeGroupData ? (
                                    <>
                                        <DiscountTags d={activeGroupData.discount} />
                                        <button title="编辑分组折扣" onClick={() => openGroupEdit(activeGroupData)} className="text-[#0f73f6] hover:text-blue-700">
                                            <EditIcon />
                                        </button>
                                    </>
                                ) : <span className="text-gray-400">未选择分组</span>}
                            </div>
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => activeGroupData && openPicker("group", activeGroupData.name)}
                                    disabled={!activeGroupData}
                                    className={`${btn} disabled:opacity-50 disabled:cursor-not-allowed`}
                                >
                                    + 添加计费项
                                </button>
                                {searchBox("group")}
                            </div>
                        </div>
                        {activeGroupData
                            ? table(filterRows(rowsOfGroup(activeGroupData.name), "group"), { showMeta: true, emptyText: emptyTextOf("group"), action: rowActions })
                            : <div className="border border-gray-200 rounded py-14 text-center text-sm text-gray-400">请先在左侧选择或新建折扣分组</div>}
                    </div>
                </div>
            ))}
            {section("single", "单独设置折扣的计费项", "不受产品及分组折扣影响", singleRows.length, (
                <>
                    <div className="flex items-center justify-end gap-3">
                        <button onClick={() => openPicker("single")} className={btn}>+ 添加计费项</button>
                        {searchBox("single")}
                    </div>
                    {table(filterRows(singleRows, "single"), { showMeta: true, showItemEffectiveTime: true, emptyText: emptyTextOf("single"), action: rowActions })}
                </>
            ))}

            {/* 编辑产品折扣 / 分组折扣 */}
            {discountEdit && (
                <Modal
                    title={discountEdit.kind === "product" ? "编辑产品折扣" : discountEdit.original ? "编辑分组折扣" : "新建分组"}
                    width={560}
                    onClose={() => setDiscountEdit(null)}
                    onOk={saveDiscountEdit}
                    okDisabled={!!nameErr || editDiscountErr}
                >
                    <div className="space-y-4">
                        {discountEdit.kind === "group" && (
                            <div>
                                <label className="block mb-1.5 text-sm text-gray-700"><span className="text-red-500 mr-0.5">*</span>分组名称</label>
                                <input
                                    value={discountEdit.name}
                                    onChange={(e) => setDiscountEdit({ ...discountEdit, name: e.target.value })}
                                    placeholder="请输入分组名称"
                                    className={inputCls(discountEdit.name !== "" ? nameErr : undefined)}
                                />
                                {discountEdit.name !== "" && nameErr && <div className="mt-1 text-xs text-red-500">{nameErr}</div>}
                            </div>
                        )}
                        {discountFields(discountEdit.values, patch => setDiscountEdit({ ...discountEdit, values: { ...discountEdit.values, ...patch } }))}
                        <EffectiveTimeField
                            value={discountEdit.effectiveTime}
                            min={discountEdit.effectiveMin}
                            onChange={(v) => setDiscountEdit({ ...discountEdit, effectiveTime: v })}
                        />
                    </div>
                </Modal>
            )}

        </div>
    );
};

// 编辑表单使用字符串，保存时再校验转换
type ItemForm = Omit<StrategyItem, "officialPrice" | "costPrice" | StrategyDiscountField> & Record<"officialPrice" | "costPrice" | StrategyDiscountField, string>;
const toForm = (i: StrategyItem): ItemForm => ({
    ...i,
    officialPrice: String(i.officialPrice),
    costPrice: String(i.costPrice),
    officialDiscount: String(i.officialDiscount),
    vipDiscount: String(i.vipDiscount),
    svipDiscount: String(i.svipDiscount),
    innerDiscount: String(i.innerDiscount),
});

export default function BillingStrategyDetail({ product, items, onItemsChange, onBack }: {
    product: StrategyProduct;
    items: StrategyItem[];
    onItemsChange: (items: StrategyItem[]) => void;
    onBack: () => void;
}) {
    const [tab, setTab] = useState<"discount" | "usage" | "combo" | "package" | "related">("discount");
    const [toastMsg, setToastMsg] = useState("");
    const [expanded, setExpanded] = useState(false);
    const [search, setSearch] = useState("");
    const [tagFilter, setTagFilter] = useState("");
    const [tagValueFilter, setTagValueFilter] = useState("");
    // 折扣设置方式筛选；选择遵循分组折扣时可进一步筛选分组
    const [sourceFilter, setSourceFilter] = useState<DiscountSource | "">("");
    const [groupFilter, setGroupFilter] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [cell, setCell] = useState<{ rowId: number; field: StrategyDiscountField; value: string } | null>(null);
    const [batch, setBatch] = useState<{ field: StrategyDiscountField; value: string } | null>(null);
    const [form, setForm] = useState<ItemForm | null>(null);
    const [removing, setRemoving] = useState<StrategyItem | null>(null);
    const [catalog, setCatalog] = useState<CatalogItem[]>(() => [
        ...BASE_CATALOG,
        ...items.filter(i => !BASE_CATALOG.some(b => b.identifier === i.identifier)).map(i => ({ identifier: i.identifier, name: i.name, unit: i.unit, rule: "用量求和" })),
    ]);
    const [picker, setPicker] = useState<Picker | null>(null);
    const [newCat, setNewCat] = useState<CatalogItem | null>(null);
    // ===== 折扣配置状态（与折扣配置 tab 共享）=====
    // 三个模块默认收起
    const [discountOpen, setDiscountOpen] = useState<Record<DiscountSource, boolean>>({ product: false, group: false, single: false });
    // 模拟：产品 id 为偶数时视为尚未设置产品折扣
    const [productDiscount, setProductDiscount] = useState<DiscountValues | null>(() => (product.id % 2 === 0 ? null : { ...PRODUCT_DISCOUNT }));
    const [productEffectiveTime, setProductEffectiveTime] = useState(product.updateTime);
    const [groups, setGroups] = useState<DiscountGroup[]>(() => DISCOUNT_GROUPS.map(g => ({ name: g.name, discount: { ...g.discount } })));
    const [groupEffectiveTimes, setGroupEffectiveTimes] = useState<Record<string, string>>(() =>
        Object.fromEntries(DISCOUNT_GROUPS.map(g => [g.name, product.updateTime])),
    );
    const [assign, setAssign] = useState<Record<number, DiscountAssignment>>({});
    const [pendingConfigs, setPendingConfigs] = useState<PendingConfigMap>({});

    const removePendingConfig = (key: string) => {
        setPendingConfigs(prev => {
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
    };
    const scheduleProductDiscount = (values: DiscountValues, effectiveTime: string) => {
        const effectiveTimestamp = new Date(effectiveTime).getTime();
        if (effectiveTimestamp <= Date.now()) {
            setProductDiscount(values);
            setProductEffectiveTime(formatEffective(effectiveTime));
            removePendingConfig("product");
            return false;
        }
        setPendingConfigs(prev => ({
            ...prev,
            product: { kind: "product", values, effectiveTime, effectiveTimestamp },
        }));
        return true;
    };
    const scheduleGroupDiscount = (original: string | undefined, name: string, values: DiscountValues, effectiveTime: string) => {
        const effectiveTimestamp = new Date(effectiveTime).getTime();
        const key = `group:${name}`;

        // 分组名称立即调整，折扣值仍遵循各自的生效时间
        if (original && original !== name) {
            const oldKey = `group:${original}`;
            setGroups(prev => prev.map(g => (g.name === original ? { ...g, name } : g)));
            setAssign(prev => {
                const next: Record<number, DiscountAssignment> = {};
                Object.entries(prev).forEach(([id, assignment]) => {
                    next[Number(id)] = assignment.group === original ? { ...assignment, group: name } : assignment;
                });
                return next;
            });
            setGroupEffectiveTimes(prev => {
                const next = { ...prev };
                next[name] = next[original] ?? product.updateTime;
                delete next[original];
                return next;
            });
            setPendingConfigs(prev => {
                const next = { ...prev };
                delete next[oldKey];
                return next;
            });
        }

        setGroups(prev => (
            prev.some(g => g.name === name)
                ? prev
                : [...prev, { name, discount: { officialDiscount: 10, vipDiscount: 10, svipDiscount: 10, innerDiscount: 10 } }]
        ));

        if (effectiveTimestamp <= Date.now()) {
            setGroups(prev => prev.map(g => (g.name === name ? { ...g, discount: values } : g)));
            setGroupEffectiveTimes(prev => ({ ...prev, [name]: formatEffective(effectiveTime) }));
            removePendingConfig(key);
            return false;
        }

        setGroupEffectiveTimes(prev => ({ ...prev, [name]: prev[name] ?? "尚未生效" }));
        setPendingConfigs(prev => ({
            ...prev,
            [key]: { kind: "group", name, values, effectiveTime, effectiveTimestamp },
        }));
        return true;
    };
    const discountState: DiscountState = {
        open: discountOpen, setOpen: setDiscountOpen, productDiscount, setProductDiscount, groups, setGroups, assign, setAssign,
        productEffectiveTime, groupEffectiveTimes, pendingConfigs, scheduleProductDiscount, scheduleGroupDiscount,
    };
    // ===== 批量操作：勾选计费项后批量设置折扣方式 =====
    const [batchMode, setBatchMode] = useState(false);
    const [checkedIds, setCheckedIds] = useState<number[]>([]);
    const [batchSource, setBatchSource] = useState<{ source: "product" | "group"; group: string } | null>(null);
    const [noProductDiscount, setNoProductDiscount] = useState(false);

    const now = () => formatTime(new Date());
    // 操作反馈：顶部居中提示，2 秒后自动消失
    const toast = (msg: string) => {
        setToastMsg(msg);
        window.setTimeout(() => setToastMsg(cur => (cur === msg ? "" : cur)), 2000);
    };
    const itemsRef = useRef(items);
    const onItemsChangeRef = useRef(onItemsChange);
    itemsRef.current = items;
    onItemsChangeRef.current = onItemsChange;

    // 待生效配置到点后统一提升为当前配置，页面无需刷新
    useEffect(() => {
        const timers = Object.entries(pendingConfigs).map(([key, config]) => window.setTimeout(() => {
            if (config.kind === "product") {
                setProductDiscount(config.values);
                setProductEffectiveTime(formatEffective(config.effectiveTime));
            } else if (config.kind === "group") {
                setGroups(prev => prev.map(g => (g.name === config.name ? { ...g, discount: config.values } : g)));
                setGroupEffectiveTimes(prev => ({ ...prev, [config.name]: formatEffective(config.effectiveTime) }));
            } else {
                onItemsChangeRef.current(itemsRef.current.map(item => (
                    item.id === config.itemId
                        ? { ...item, ...config.patch, effectiveTime: formatEffective(config.effectiveTime), updateTime: formatTime(new Date()) }
                        : item
                )));
                setAssign(prev => ({ ...prev, [config.itemId]: config.assignment }));
            }

            setPendingConfigs(prev => {
                if (prev[key]?.effectiveTimestamp !== config.effectiveTimestamp) return prev;
                const next = { ...prev };
                delete next[key];
                return next;
            });
            const label = config.kind === "product" ? "产品折扣" : config.kind === "group" ? `分组折扣（${config.name}）` : "计费项折扣";
            toast(`${label}配置已生效`);
        }, Math.max(0, config.effectiveTimestamp - Date.now())));

        return () => timers.forEach(timer => window.clearTimeout(timer));
    }, [pendingConfigs]);

    const tagNames = Array.from(new Set(items.map(i => i.tagName)));
    const tagValues = Array.from(new Set(items.filter(i => i.tagName === tagFilter).map(i => i.tagValue)));
    const keyword = search.trim().toLowerCase();
    // 计费项折扣设置方式：与折扣配置 tab 归属一致（手工指定优先，未指定时推导）
    const sourceOf = (i: StrategyItem): DiscountAssignment => assign[i.id] ?? getDiscountSource(i);
    // 分组被删除/重命名后，原筛选分组失效时视为不限分组
    const effGroupFilter = sourceFilter === "group" && groups.some(g => g.name === groupFilter) ? groupFilter : "";
    const filtered = items.filter(i => {
        const s = sourceOf(i);
        return (!keyword || i.name.toLowerCase().includes(keyword)) &&
            (!tagFilter || i.tagName === tagFilter) &&
            (!tagValueFilter || i.tagValue === tagValueFilter) &&
            (!sourceFilter || s.source === sourceFilter) &&
            (!effGroupFilter || s.group === effGroupFilter);
    });
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const curPage = Math.min(page, totalPages);
    const rows = filtered.slice((curPage - 1) * pageSize, curPage * pageSize);

    const patchItem = (id: number, patch: Partial<StrategyItem>) => {
        const t = now();
        removePendingConfig(`item:${id}`);
        onItemsChange(items.map(i => (i.id === id ? { ...i, ...patch, effectiveTime: patch.effectiveTime ?? t, updateTime: t } : i)));
    };

    // ===== 批量操作 =====
    const pageIds = rows.map(r => r.id);
    const pageAllChecked = pageIds.length > 0 && pageIds.every(id => checkedIds.includes(id));
    const pageSomeChecked = pageIds.some(id => checkedIds.includes(id));
    const toggleChecked = (id: number) => setCheckedIds(ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]));
    const togglePageAll = () => setCheckedIds(ids => (pageAllChecked ? ids.filter(id => !pageIds.includes(id)) : Array.from(new Set([...ids, ...pageIds]))));
    const exitBatch = () => { setBatchMode(false); setCheckedIds([]); setBatchSource(null); };
    const applyBatchSource = () => {
        if (!batchSource) return;
        let values: DiscountValues;
        let target: DiscountAssignment;
        let label: string;
        if (batchSource.source === "product") {
            if (!productDiscount) { setBatchSource(null); setNoProductDiscount(true); return; }
            values = productDiscount;
            target = { source: "product" };
            label = "产品折扣";
        } else {
            const g = groups.find(x => x.name === batchSource.group);
            if (!g) return;
            values = g.discount;
            target = { source: "group", group: g.name };
            label = `分组折扣（${g.name}）`;
        }
        const ids = new Set(checkedIds);
        const t = now();
        onItemsChange(items.map(i => (ids.has(i.id) ? { ...i, ...values, effectiveTime: t, updateTime: t } : i)));
        setPendingConfigs(prev => {
            const next = { ...prev };
            ids.forEach(id => { delete next[`item:${id}`]; });
            return next;
        });
        setAssign(prev => {
            const next = { ...prev };
            ids.forEach(id => { next[id] = target; });
            return next;
        });
        toast(`已将 ${ids.size} 个计费项设为遵循${label}`);
        exitBatch();
    };
    // 跳转到折扣配置并展开产品折扣模块
    const gotoProductDiscount = () => {
        setNoProductDiscount(false);
        setBatchSource(null);
        setDiscountOpen(o => ({ ...o, product: true }));
        setTab("discount");
        window.setTimeout(() => document.getElementById("discount-section-product")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    };

    const commitCell = () => {
        if (!cell) return;
        const n = parseDiscount(cell.value);
        if (n !== null) patchItem(cell.rowId, { [cell.field]: n });
        setCell(null);
    };

    const batchValue = batch ? parseDiscount(batch.value) : null;
    const applyBatch = () => {
        if (!batch || batchValue === null) return;
        const ids = new Set(filtered.map(i => i.id));
        const t = now();
        onItemsChange(items.map(i => (ids.has(i.id) ? { ...i, [batch.field]: batchValue, effectiveTime: t, updateTime: t } : i)));
        setPendingConfigs(prev => {
            const next = { ...prev };
            ids.forEach(id => { delete next[`item:${id}`]; });
            return next;
        });
        toast(`已将 ${ids.size} 个计费项的${DISCOUNT_COLUMNS.find(c => c.field === batch.field)?.label}设为 ${batchValue.toFixed(2)}`);
        setBatch(null);
    };

    const formErrors: Partial<Record<keyof ItemForm, string>> = {};
    if (form) {
        if (!form.name.trim()) formErrors.name = "请输入计费项名称";
        if (!form.identifier.trim()) formErrors.identifier = "请输入计费项标识";
        else if (items.some(i => i.identifier === form.identifier.trim() && i.id !== form.id)) formErrors.identifier = "计费项标识已存在";
        if (parsePrice(form.officialPrice) === null) formErrors.officialPrice = "请输入不小于 0 的价格，最多 4 位小数";
        if (parsePrice(form.costPrice) === null) formErrors.costPrice = "请输入不小于 0 的价格，最多 4 位小数";
        DISCOUNT_COLUMNS.forEach(c => { if (parseDiscount(form[c.field]) === null) formErrors[c.field] = "范围 0~10，最多 2 位小数"; });
    }
    const saveForm = () => {
        if (!form || Object.keys(formErrors).length) return;
        const item: StrategyItem = {
            ...form,
            name: form.name.trim(),
            identifier: form.identifier.trim(),
            officialPrice: Number(form.officialPrice),
            costPrice: Number(form.costPrice),
            officialDiscount: Number(form.officialDiscount),
            vipDiscount: Number(form.vipDiscount),
            svipDiscount: Number(form.svipDiscount),
            innerDiscount: Number(form.innerDiscount),
            updateTime: now(),
        };
        item.effectiveTime = item.updateTime;
        if (form.id === 0) {
            onItemsChange([...items, { ...item, id: Math.max(0, ...items.map(i => i.id)) + 1, createTime: item.updateTime }]);
            toast("计费项已添加");
        } else {
            removePendingConfig(`item:${form.id}`);
            onItemsChange(items.map(i => (i.id === form.id ? item : i)));
            toast("计费项已更新");
        }
        setForm(null);
    };
    // ===== 添加计费项：第一步选择已创建的计费项，第二步设置价格与折扣 =====
    const addedIds = new Set(items.map(i => i.identifier));
    // 折扣配置中的“添加计费项”复用同一套两步抽屉；preset 为第二步默认选中的折扣方式
    // 折扣配置模块传入 preset 时，第二步折扣方式锁定为该模块对应方式
    const openCreate = (opts?: OpenAddOptions) => setPicker({ step: 1, keyword: "", selected: [], prices: {}, preset: opts?.preset, onAdded: opts?.onAdded, lockSource: !!opts?.preset });
    // 编辑计费项：直接进入第二步，回填当前价格、折扣与折扣方式；从折扣配置模块编辑时锁定折扣方式
    const openEditItem = (item: StrategyItem, lockSource = false) => {
        const a = assign[item.id] ?? getDiscountSource(item);
        const t = toLocalInput(new Date());
        setPicker({
            step: 2, keyword: "", selected: [item.identifier], editItem: item, lockSource,
            prices: {
                [item.identifier]: {
                    cycle: item.cycle, officialPrice: String(item.officialPrice), costPrice: String(item.costPrice),
                    ...toDiscountStrings(item), showOnPricing: item.showOnPricing, pricingMode: "single",
                    discountSource: a.source, discountGroup: a.group ?? "",
                    effectiveTime: t, effectiveMin: t,
                },
            },
        });
    };
    // 按折扣方式解析第二步展示的折扣：单独设置返回 undefined；遵循产品/分组但折扣不可用（未设置产品折扣 / 未选分组）返回 null
    const resolveDiscount = (p: PriceForm): { label: string; values: DiscountValues } | null | undefined => {
        if (p.discountSource === "single") return undefined;
        if (p.discountSource === "product") return productDiscount ? { label: "产品折扣", values: productDiscount } : null;
        const g = groups.find(x => x.name === p.discountGroup);
        return g ? { label: `分组折扣（${g.name}）`, values: g.discount } : null;
    };
    const assignmentOf = (p: PriceForm): DiscountAssignment =>
        p.discountSource === "group" ? { source: "group", group: p.discountGroup } : { source: p.discountSource };
    // 第二步展示的计费项信息：优先取计费项库，编辑的计费项不在库中时按计费项本身信息展示
    const catalogOf = (id: string): CatalogItem => {
        const c = catalog.find(x => x.identifier === id);
        if (c) return c;
        const it = picker?.editItem ?? items.find(i => i.identifier === id);
        return { identifier: id, name: it?.name ?? id, unit: it?.unit ?? "", rule: "用量求和" };
    };
    // 第一步为单选：选中即替换当前选择
    const toggleSel = (id: string) =>
        setPicker(p => p && ({ ...p, selected: [id] }));
    const goStep2 = () => {
        if (!picker || picker.selected.length === 0) return;
        const prices = { ...picker.prices };
        picker.selected.forEach(id => {
            if (!prices[id]) {
                // 默认折扣方式：折扣配置模块预设优先；否则已设置产品折扣时默认遵循产品折扣，未设置时默认单独设置
                const preset: DiscountAssignment = picker.preset ?? { source: productDiscount ? "product" : "single" };
                prices[id] = {
                    cycle: "小时", officialPrice: "", costPrice: "", officialDiscount: "10", vipDiscount: "10", svipDiscount: "10", innerDiscount: "10",
                    showOnPricing: true, pricingMode: "single", discountSource: preset.source, discountGroup: preset.group ?? "",
                };
            }
        });
        setPicker({ ...picker, step: 2, prices });
    };
    const setPrice = (id: string, patch: Partial<PriceForm>) =>
        setPicker(p => p && ({ ...p, prices: { ...p.prices, [id]: { ...p.prices[id], ...patch } } }));
    const step2Invalid = !!picker && picker.step === 2 && picker.selected.some(id => {
        const p = picker.prices[id];
        if (priceInvalid(p, "officialPrice") || priceInvalid(p, "costPrice")) return true;
        if (picker.editItem && effectiveTimeErr(p.effectiveTime ?? "", p.effectiveMin ?? "")) return true;
        if (p.discountSource === "single") return DISCOUNT_COLUMNS.some(c => priceInvalid(p, c.field));
        return resolveDiscount(p) === null;
    });
    // 折扣最终取值：遵循产品/分组时取对应折扣，单独设置时取手填值
    const finalDiscounts = (p: PriceForm): DiscountValues => resolveDiscount(p)?.values ?? {
        officialDiscount: Number(p.officialDiscount), vipDiscount: Number(p.vipDiscount),
        svipDiscount: Number(p.svipDiscount), innerDiscount: Number(p.innerDiscount),
    };
    const scheduleItemConfig = (itemId: number, patch: Partial<StrategyItem>, assignment: DiscountAssignment, effectiveTime: string) => {
        const key = `item:${itemId}`;
        const effectiveTimestamp = new Date(effectiveTime).getTime();
        if (effectiveTimestamp <= Date.now()) {
            const t = now();
            onItemsChange(items.map(item => (
                item.id === itemId
                    ? { ...item, ...patch, effectiveTime: formatEffective(effectiveTime), updateTime: t }
                    : item
            )));
            setAssign(prev => ({ ...prev, [itemId]: assignment }));
            removePendingConfig(key);
            return false;
        }
        setPendingConfigs(prev => ({
            ...prev,
            [key]: { kind: "item", itemId, patch, assignment, effectiveTime, effectiveTimestamp },
        }));
        return true;
    };
    const confirmAdd = () => {
        if (!picker || step2Invalid) return;
        if (picker.editItem) {
            const e = picker.editItem;
            const p = picker.prices[e.identifier];
            const patch: Partial<StrategyItem> = {
                cycle: p.cycle, showOnPricing: p.showOnPricing,
                officialPrice: Number(p.officialPrice), costPrice: Number(p.costPrice),
                ...finalDiscounts(p),
            };
            const effectiveTime = p.effectiveTime ?? "";
            const pending = scheduleItemConfig(e.id, patch, assignmentOf(p), effectiveTime);
            toast(pending ? `计费项配置已提交，将于 ${formatEffective(effectiveTime)} 生效` : `计费项已更新，生效时间 ${formatEffective(effectiveTime)}`);
            setPicker(null);
            return;
        }
        let nextId = Math.max(0, ...items.map(i => i.id));
        const t = now();
        const added: StrategyItem[] = picker.selected.map(id => {
            const c = catalog.find(x => x.identifier === id)!;
            const p = picker.prices[id];
            return {
                id: ++nextId, name: c.name, tagName: "默认", tagValue: "默认", identifier: c.identifier, cycle: p.cycle, unit: c.unit,
                officialPrice: Number(p.officialPrice), costPrice: Number(p.costPrice),
                ...finalDiscounts(p),
                showOnPricing: p.showOnPricing, effectiveTime: t, createTime: t, updateTime: t,
            };
        });
        onItemsChange([...items, ...added]);
        // 记录计费项的折扣归属，折扣配置 tab 按此分到产品折扣 / 分组折扣 / 单独设置折扣模块
        setAssign(prev => {
            const next = { ...prev };
            added.forEach(i => { next[i.id] = assignmentOf(picker.prices[i.identifier]); });
            return next;
        });
        picker.onAdded?.(added);
        toast(`已添加 ${added.length} 个计费项`);
        setPicker(null);
    };
    // 新增计费项：写入计费项库并自动勾选
    const newCatErrors: Partial<Record<keyof CatalogItem, string>> = {};
    if (newCat) {
        if (!newCat.name.trim()) newCatErrors.name = "请输入计费项名称";
        if (!newCat.identifier.trim()) newCatErrors.identifier = "请输入标识符";
        else if (catalog.some(c => c.identifier === newCat.identifier.trim())) newCatErrors.identifier = "标识符已存在";
    }
    const saveNewCat = () => {
        if (!newCat || Object.keys(newCatErrors).length) return;
        const c = { ...newCat, name: newCat.name.trim(), identifier: newCat.identifier.trim() };
        setCatalog([c, ...catalog]);
        setPicker(p => p && ({ ...p, keyword: "", selected: [c.identifier] }));
        toast("计费项已创建");
        setNewCat(null);
    };

    const exportList = () => {
        const header = ["序号", "计费项名称", "标签名称", "计费项标识", "出账周期", "官方标准价", "成本价", "折扣设置方式", ...DISCOUNT_COLUMNS.map(c => c.label), "定价页展示", "创建时间", "更新时间"];
        const lines = filtered.map((i, idx) => [
            idx + 1, i.name, "默认", i.identifier, i.cycle,
            `单一报价：¥${i.officialPrice} / ${i.unit}`, `单一报价：¥${i.costPrice} / ${i.unit}`,
            (() => { const s = sourceOf(i); return s.source === "group" ? `${SOURCE_LABELS.group}（${s.group ?? ""}）` : SOURCE_LABELS[s.source]; })(),
            ...DISCOUNT_COLUMNS.map(c => i[c.field].toFixed(2)),
            i.showOnPricing ? "展示" : "不展示", i.createTime, i.updateTime,
        ]);
        const csv = [header, ...lines].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
        a.download = `${getProductSign(product.product)}_按量计费项.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    };

    const th = "px-2.5 py-3 text-left text-sm font-medium text-gray-900 align-middle";
    const td = "px-2.5 py-4 text-sm text-gray-700 align-middle";
    const inputCls = (err?: string) => `h-8 w-full px-3 border rounded text-sm focus:outline-none ${err ? "border-red-500" : "border-gray-300 focus:border-[#0f73f6]"}`;
    const field = (label: string, key: keyof ItemForm, required = true, suffix?: string) => (
        <div>
            <label className="block mb-1.5 text-sm text-gray-700">{required && <span className="text-red-500 mr-0.5">*</span>}{label}</label>
            <div className="flex items-center gap-2">
                <input
                    value={String(form![key])}
                    onChange={(e) => setForm({ ...form!, [key]: e.target.value })}
                    className={inputCls(formErrors[key])}
                />
                {suffix && <span className="text-sm text-gray-500 whitespace-nowrap">{suffix}</span>}
            </div>
            {formErrors[key] && <div className="mt-1 text-xs text-red-500">{formErrors[key]}</div>}
        </div>
    );
    const select = (label: string, key: "cycle" | "unit", options: string[]) => (
        <div>
            <label className="block mb-1.5 text-sm text-gray-700"><span className="text-red-500 mr-0.5">*</span>{label}</label>
            <select value={form![key]} onChange={(e) => setForm({ ...form!, [key]: e.target.value })} className={`${inputCls()} bg-white`}>
                {options.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
        </div>
    );

    return (
        <div className="bg-white rounded-lg border border-gray-200">
            {/* 返回 */}
            <div className="px-5 py-4 border-b border-gray-200">
                <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-gray-900 hover:text-[#0f73f6]">
                    <ArrowIcon d="M15 19l-7-7 7-7" />
                    计费策略管理
                </button>
            </div>

            {/* 产品信息 */}
            <div className="px-5 pt-5">
                <div className="border border-gray-200 rounded bg-gray-50">
                    <div className="flex items-center justify-between px-5 py-3">
                        <div className="flex items-center gap-5 text-sm">
                            <span className="font-medium text-gray-900">{product.product}</span>
                            <button className="text-[#0f73f6] hover:text-blue-700">产品结算设置</button>
                        </div>
                        <button onClick={() => setExpanded(v => !v)} className="text-gray-500 hover:text-gray-700">
                            <ArrowIcon d="M19 9l-7 7-7-7" className={`w-4 h-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
                        </button>
                    </div>
                    {expanded && (
                        <div className="grid grid-cols-4 gap-4 px-5 pb-4 text-sm text-gray-700">
                            <div><span className="text-gray-500">产品标识：</span>{getProductSign(product.product)}</div>
                            <div><span className="text-gray-500">按量计费项数：</span>{items.length}</div>
                            <div><span className="text-gray-500">计费策略创建时间：</span>{product.createTime}</div>
                            <div><span className="text-gray-500">计费策略更新时间：</span>{product.updateTime}</div>
                        </div>
                    )}
                </div>
            </div>

            {/* Tabs；badge=true 的 tab 为本期有改动 */}
            <div className="flex items-center gap-10 px-5 mt-4 border-b border-gray-200">
                {([["discount", "折扣配置", true], ["usage", "按量计费项", true], ["combo", "组合计费项", false], ["package", "资源包", false], ["related", "关联其他产品计费项", false]] as const).map(([k, label, badge]) => (
                    <button
                        key={k}
                        onClick={() => setTab(k)}
                        className={`flex items-center gap-1.5 py-3 text-sm border-b-2 -mb-px ${tab === k ? "border-[#0f73f6] text-[#0f73f6] font-medium" : "border-transparent text-gray-900 hover:text-[#0f73f6]"}`}
                    >
                        {label}
                        {badge && (
                            <span className="px-1 py-0.5 text-[10px] font-normal leading-none rounded bg-orange-500 text-white flex-shrink-0 whitespace-nowrap">本期改动</span>
                        )}
                    </button>
                ))}
            </div>

            {/* 折扣配置常驻挂载（仅隐藏），切换 tab 时保留分组、展开状态等 */}
            <div className={tab === "discount" ? "" : "hidden"}>
                <DiscountConfig
                    items={items}
                    toast={toast}
                    openAdd={openCreate}
                    openEdit={openEditItem}
                    onTogglePricing={(item) => patchItem(item.id, { showOnPricing: !item.showOnPricing })}
                    onRemove={setRemoving}
                    state={discountState}
                />
            </div>
            {tab === "discount" ? null : tab !== "usage" ? (
                <div className="py-20 text-center text-sm text-gray-400">暂无数据</div>
            ) : (
                <>
                    {/* 工具栏 */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <input
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                                placeholder="计费项名称搜索"
                                className="h-8 w-[200px] px-3 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f73f6]"
                            />
                            <select
                                value={tagFilter}
                                onChange={(e) => { setTagFilter(e.target.value); setTagValueFilter(""); setPage(1); }}
                                className={`h-8 w-[200px] px-3 border border-gray-300 rounded text-sm bg-white focus:outline-none focus:border-[#0f73f6] ${tagFilter ? "text-gray-900" : "text-gray-400"}`}
                            >
                                <option value="">系统标签列表</option>
                                {tagNames.map(t => <option key={t} value={t} className="text-gray-900">{t}</option>)}
                            </select>
                            <select
                                value={tagValueFilter}
                                disabled={!tagFilter}
                                onChange={(e) => { setTagValueFilter(e.target.value); setPage(1); }}
                                className={`h-8 w-[200px] px-3 border border-gray-300 rounded text-sm bg-white focus:outline-none focus:border-[#0f73f6] disabled:bg-gray-50 disabled:cursor-not-allowed ${tagValueFilter ? "text-gray-900" : "text-gray-400"}`}
                            >
                                <option value="">标签值列表</option>
                                {tagValues.map(v => <option key={v} value={v} className="text-gray-900">{v}</option>)}
                            </select>
                            <select
                                value={sourceFilter}
                                onChange={(e) => { setSourceFilter(e.target.value as DiscountSource | ""); setGroupFilter(""); setPage(1); }}
                                className={`h-8 w-[160px] px-3 border border-gray-300 rounded text-sm bg-white focus:outline-none focus:border-[#0f73f6] ${sourceFilter ? "text-gray-900" : "text-gray-400"}`}
                            >
                                <option value="">折扣设置方式</option>
                                {(Object.keys(SOURCE_LABELS) as DiscountSource[]).map(s => <option key={s} value={s} className="text-gray-900">{SOURCE_LABELS[s]}</option>)}
                            </select>
                            {sourceFilter === "group" && (
                                <select
                                    value={effGroupFilter}
                                    onChange={(e) => { setGroupFilter(e.target.value); setPage(1); }}
                                    className={`h-8 w-[180px] px-3 border border-gray-300 rounded text-sm bg-white focus:outline-none focus:border-[#0f73f6] ${effGroupFilter ? "text-gray-900" : "text-gray-400"}`}
                                >
                                    <option value="">全部分组</option>
                                    {groups.map(g => <option key={g.name} value={g.name} className="text-gray-900">{g.name}</option>)}
                                </select>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5">
                            {batchMode ? (
                                <>
                                    <span className="mr-2 text-sm text-gray-600">已选 <span className="text-[#0f73f6]">{checkedIds.length}</span> 项</span>
                                    <button
                                        onClick={() => setBatchSource({ source: "product", group: groups[0]?.name ?? "" })}
                                        disabled={checkedIds.length === 0}
                                        className="h-8 px-4 rounded bg-[#0f73f6] text-white text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        批量设置折扣方式
                                    </button>
                                    <button onClick={exitBatch} className="h-8 px-4 rounded border border-gray-300 text-sm text-gray-700 hover:border-[#0f73f6] hover:text-[#0f73f6]">取消批量操作</button>
                                </>
                            ) : (
                                <>
                                    <button onClick={() => { setBatchMode(true); setCheckedIds([]); }} className="h-8 px-4 rounded border border-[#0f73f6] text-[#0f73f6] text-sm hover:bg-blue-50">批量操作</button>
                                    <button onClick={exportList} className="h-8 px-4 rounded bg-[#0f73f6] text-white text-sm hover:bg-blue-700">导出列表</button>
                                    <button onClick={() => openCreate()} className="h-8 px-4 rounded bg-[#0f73f6] text-white text-sm hover:bg-blue-700">+ 添加计费项</button>
                                </>
                            )}
                        </div>
                    </div>

                    {/* 列表 */}
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[1650px]">
                            <thead className="bg-gray-50 border-y border-gray-200">
                                <tr>
                                    <th className={`${th} w-[50px]`}>
                                        {batchMode ? (
                                            <input
                                                type="checkbox"
                                                title="全选当前页"
                                                checked={pageAllChecked}
                                                ref={el => { if (el) el.indeterminate = !pageAllChecked && pageSomeChecked; }}
                                                onChange={togglePageAll}
                                                className="w-4 h-4 accent-[#0f73f6] cursor-pointer align-middle"
                                            />
                                        ) : "序号"}
                                    </th>
                                    <th className={`${th} w-[120px]`}>计费项名称</th>
                                    <th className={`${th} whitespace-nowrap`}>标签名称</th>
                                    <th className={`${th} w-[110px]`}>计费项标识</th>
                                    <th className={`${th} whitespace-nowrap`}>出账周期</th>
                                    <th className={`${th} w-[150px]`}>官方标准价</th>
                                    <th className={`${th} w-[150px]`}>成本价</th>
                                    {/* 折扣设置方式：本期改动列，背景高亮 */}
                                    <th className={`${th} w-[140px] whitespace-nowrap bg-amber-50 border-x border-amber-200`}>折扣设置方式</th>
                                    {DISCOUNT_COLUMNS.map(c => (
                                        <th key={c.field} className={th}>
                                            <div className="whitespace-nowrap">{c.label}</div>
                                            <button
                                                title={`批量设置${c.label}`}
                                                onClick={() => setBatch({ field: c.field, value: "" })}
                                                className="mt-1.5 text-[#0f73f6] hover:text-blue-700"
                                            >
                                                <EditIcon />
                                            </button>
                                        </th>
                                    ))}
                                    <th className={`${th} whitespace-nowrap`}>定价页展示</th>
                                    <th className={`${th} w-[100px]`}>创建时间</th>
                                    <th className={`${th} w-[100px]`}>更新时间</th>
                                    <th className={`${th} w-[90px]`}>操作</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.length === 0 ? (
                                    <tr><td colSpan={16} className="py-12 text-center text-sm text-gray-400">暂无数据</td></tr>
                                ) : rows.map((row, idx) => (
                                    <tr key={row.id} className={`border-b border-gray-100 ${batchMode && checkedIds.includes(row.id) ? "bg-blue-50" : "hover:bg-gray-50"}`}>
                                        <td className={td}>
                                            {batchMode ? (
                                                <input
                                                    type="checkbox"
                                                    checked={checkedIds.includes(row.id)}
                                                    onChange={() => toggleChecked(row.id)}
                                                    className="w-4 h-4 accent-[#0f73f6] cursor-pointer align-middle"
                                                />
                                            ) : (curPage - 1) * pageSize + idx + 1}
                                        </td>
                                        <td className={td}>
                                            <div className="break-all">{row.name}</div>
                                            {sourceOf(row).source === "single" && (
                                                <EffectiveTimeHint
                                                    danger
                                                    showTip
                                                    current={row.effectiveTime ?? row.updateTime}
                                                    pending={pendingConfigs[`item:${row.id}`]?.effectiveTime
                                                        ? formatEffective(pendingConfigs[`item:${row.id}`]!.effectiveTime)
                                                        : undefined}
                                                />
                                            )}
                                        </td>
                                        <td className={`${td} whitespace-nowrap`}>默认</td>
                                        <td className={`${td} break-all`}>{row.identifier}</td>
                                        <td className={`${td} whitespace-nowrap`}>{row.cycle}</td>
                                        <td className={`${td} whitespace-nowrap`}>单一报价：&nbsp;¥{row.officialPrice} / {row.unit}</td>
                                        <td className={`${td} whitespace-nowrap`}>单一报价：&nbsp;¥{row.costPrice} / {row.unit}</td>
                                        {(() => {
                                            const s = sourceOf(row);
                                            return (
                                                <td className={`${td} bg-amber-50 border-x border-amber-200`}>
                                                    <div className="whitespace-nowrap">{SOURCE_LABELS[s.source]}</div>
                                                    {s.source === "group" && <div className="mt-1 text-xs text-gray-500 break-all">{s.group}</div>}
                                                </td>
                                            );
                                        })()}
                                        {DISCOUNT_COLUMNS.map(c => {
                                            const editing = cell && cell.rowId === row.id && cell.field === c.field;
                                            return (
                                                <td key={c.field} className={`${td} whitespace-nowrap`}>
                                                    {editing ? (
                                                        <input
                                                            autoFocus
                                                            value={cell.value}
                                                            onChange={(e) => setCell({ ...cell, value: e.target.value })}
                                                            onKeyDown={(e) => { if (e.key === "Enter") commitCell(); if (e.key === "Escape") setCell(null); }}
                                                            onBlur={commitCell}
                                                            title="范围 0~10，最多 2 位小数；回车保存，Esc 取消"
                                                            className={`w-16 h-7 px-1.5 border rounded text-sm focus:outline-none ${parseDiscount(cell.value) === null ? "border-red-500" : "border-[#0f73f6]"}`}
                                                        />
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5">
                                                            {row[c.field].toFixed(2)}
                                                            <button
                                                                title="编辑折扣"
                                                                onClick={() => setCell({ rowId: row.id, field: c.field, value: String(row[c.field]) })}
                                                                className="text-[#0f73f6] hover:text-blue-700"
                                                            >
                                                                <EditIcon />
                                                            </button>
                                                        </span>
                                                    )}
                                                </td>
                                            );
                                        })}
                                        <td className={td}>
                                            <button
                                                onClick={() => patchItem(row.id, { showOnPricing: !row.showOnPricing })}
                                                className={`relative w-10 h-5 rounded-full transition-colors ${row.showOnPricing ? "bg-[#0f73f6]" : "bg-gray-300"}`}
                                            >
                                                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${row.showOnPricing ? "left-[22px]" : "left-0.5"}`} />
                                            </button>
                                        </td>
                                        <td className={td}>{row.createTime}</td>
                                        <td className={td}>{row.updateTime}</td>
                                        <td className={`${td} whitespace-nowrap`}>
                                            <button onClick={() => openEditItem(row)} className="text-[#0f73f6] hover:text-blue-700 mr-2">编辑</button>
                                            <button onClick={() => setRemoving(row)} className="text-[#0f73f6] hover:text-blue-700">移除</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* 分页 */}
                    <div className="flex items-center justify-end gap-4 px-5 py-4 text-sm text-gray-700">
                        <span>共 {total} 条</span>
                        <select
                            value={pageSize}
                            onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                            className="h-8 w-[100px] px-3 border border-gray-300 rounded text-sm bg-white focus:outline-none focus:border-[#0f73f6]"
                        >
                            {[10, 20, 50].map(s => <option key={s} value={s}>{s}条/页</option>)}
                        </select>
                        <div className="flex items-center gap-1.5">
                            <button
                                onClick={() => setPage(Math.max(1, curPage - 1))}
                                disabled={curPage === 1}
                                className="w-8 h-8 flex items-center justify-center rounded bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ArrowIcon d="M15 19l-7-7 7-7" />
                            </button>
                            {(() => {
                                let start = Math.max(1, curPage - 3);
                                const end = Math.min(totalPages, start + 6);
                                start = Math.max(1, end - 6);
                                const list: number[] = [];
                                for (let i = start; i <= end; i++) list.push(i);
                                return list.map(p => (
                                    <button
                                        key={p}
                                        onClick={() => setPage(p)}
                                        className={`w-8 h-8 flex items-center justify-center rounded text-sm ${p === curPage ? "bg-[#0f73f6] text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                                    >
                                        {p}
                                    </button>
                                ));
                            })()}
                            <button
                                onClick={() => setPage(Math.min(totalPages, curPage + 1))}
                                disabled={curPage === totalPages}
                                className="w-8 h-8 flex items-center justify-center rounded bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ArrowIcon d="M9 5l7 7-7 7" />
                            </button>
                        </div>
                        <div className="flex items-center gap-2">
                            <span>前往</span>
                            <input
                                type="number"
                                min={1}
                                max={totalPages}
                                value={page}
                                onChange={(e) => setPage(Number(e.target.value) || 1)}
                                onKeyDown={(e) => { if (e.key === "Enter") setPage(Math.min(totalPages, Math.max(1, Number(page) || 1))); }}
                                className="w-[46px] h-8 px-1 border border-gray-300 rounded text-center text-sm focus:outline-none focus:border-[#0f73f6]"
                            />
                            <span>页</span>
                        </div>
                    </div>
                </>
            )}

            {/* 批量设置折扣方式 */}
            {batchSource && (() => {
                const g = groups.find(x => x.name === batchSource.group);
                const preview = batchSource.source === "product" ? productDiscount : g?.discount ?? null;
                const radio = (value: "product" | "group", label: string) => (
                    <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-700">
                        <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${batchSource.source === value ? "border-[#0f73f6]" : "border-gray-400"}`}>
                            {batchSource.source === value && <span className="w-2 h-2 rounded-full bg-[#0f73f6]" />}
                        </span>
                        <input type="radio" name="batch-discount-source" className="hidden" checked={batchSource.source === value} onChange={() => setBatchSource({ ...batchSource, source: value })} />
                        {label}
                    </label>
                );
                return (
                    <Modal
                        title="批量设置折扣方式"
                        width={520}
                        onClose={() => setBatchSource(null)}
                        onOk={applyBatchSource}
                        okDisabled={batchSource.source === "group" && !g}
                    >
                        <p className="mb-4 text-sm text-gray-600">
                            将对已选的 <span className="text-[#0f73f6]">{checkedIds.length}</span> 个计费项生效，确定后其折扣将统一改为所选折扣方式的折扣。
                        </p>
                        <div className="flex items-start mb-4">
                            <span className="w-[84px] flex-shrink-0 text-sm text-gray-700 leading-5"><span className="text-red-500 mr-0.5">*</span>折扣方式：</span>
                            <div className="flex items-center gap-7">
                                {radio("product", "遵循产品折扣")}
                                {radio("group", "遵循分组折扣")}
                            </div>
                        </div>
                        {batchSource.source === "group" && (
                            <div className="flex items-start mb-4">
                                <span className="w-[84px] flex-shrink-0 text-sm text-gray-700 leading-8"><span className="text-red-500 mr-0.5">*</span>分组：</span>
                                <div className="flex-1">
                                    <select
                                        value={batchSource.group}
                                        onChange={(e) => setBatchSource({ ...batchSource, group: e.target.value })}
                                        className={`${inputCls()} bg-white ${batchSource.group ? "text-gray-900" : "text-gray-400"}`}
                                    >
                                        <option value="">请选择分组</option>
                                        {groups.map(x => <option key={x.name} value={x.name} className="text-gray-900">{x.name}</option>)}
                                    </select>
                                    {groups.length === 0 && <div className="mt-1 text-xs text-gray-400">暂无分组，请先在折扣配置中新建分组</div>}
                                </div>
                            </div>
                        )}
                        <div className="flex items-start">
                            <span className="w-[84px] flex-shrink-0 text-sm text-gray-700 leading-6">折扣预览：</span>
                            {preview ? (
                                <div className="flex flex-wrap gap-2">
                                    {DISCOUNT_COLUMNS.map(c => (
                                        <span key={c.field} className="px-2 py-0.5 rounded bg-blue-50 text-xs text-[#0f73f6] whitespace-nowrap leading-5">
                                            {c.label.replace("（折）", "")}：{preview[c.field].toFixed(2)} 折
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <span className="text-sm text-gray-400 leading-6">{batchSource.source === "product" ? "产品折扣未设置" : "请选择分组"}</span>
                            )}
                        </div>
                    </Modal>
                );
            })()}

            {/* 未设置产品折扣提醒 */}
            {noProductDiscount && (
                <Modal
                    title="提示"
                    width={440}
                    onClose={() => setNoProductDiscount(false)}
                    onOk={() => setNoProductDiscount(false)}
                    footer={<button onClick={() => setNoProductDiscount(false)} className="h-8 px-4 rounded bg-[#0f73f6] text-sm text-white hover:bg-blue-700">我知道了</button>}
                >
                    <div className="flex items-start gap-3">
                        <svg className="w-5 h-5 text-orange-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="9" strokeWidth={2} />
                            <path strokeLinecap="round" strokeWidth={2} d="M12 7v6M12 16.5v.5" />
                        </svg>
                        <div className="text-sm text-gray-700 leading-6">
                            当前产品尚未设置产品折扣，请先设置
                            <button onClick={gotoProductDiscount} className="mx-0.5 text-[#0f73f6] hover:text-blue-700 hover:underline">产品折扣</button>
                            后再批量设置为遵循产品折扣。
                        </div>
                    </div>
                </Modal>
            )}

            {/* 批量设置折扣 */}
            {batch && (
                <Modal
                    title={`批量设置${DISCOUNT_COLUMNS.find(c => c.field === batch.field)?.label}`}
                    width={440}
                    onClose={() => setBatch(null)}
                    onOk={applyBatch}
                    okDisabled={batchValue === null}
                >
                    <p className="mb-4 text-sm text-gray-600">
                        将对当前筛选结果中的 <span className="text-[#0f73f6]">{filtered.length}</span> 个计费项生效。
                    </p>
                    <label className="block mb-1.5 text-sm text-gray-700"><span className="text-red-500 mr-0.5">*</span>折扣</label>
                    <input
                        autoFocus
                        value={batch.value}
                        onChange={(e) => setBatch({ ...batch, value: e.target.value })}
                        placeholder="请输入 0~10 之间的折扣，如 8.5"
                        className={inputCls(batchValue === null ? "err" : undefined)}
                    />
                    {batchValue === null && batch.value !== "" && <div className="mt-1 text-xs text-red-500">范围 0~10，最多 2 位小数</div>}
                </Modal>
            )}

            {/* 添加计费项 - 第一步：选择已创建的计费项 */}
            {picker && picker.step === 1 && (() => {
                const kw = picker.keyword.trim().toLowerCase();
                const list = catalog.filter(c => !kw || c.name.toLowerCase().includes(kw) || c.identifier.toLowerCase().includes(kw));
                const selectedItem = catalog.find(c => c.identifier === picker.selected[0]);
                return (
                    <Drawer
                        title="添加计费项"
                        width="min(1100px, 94vw)"
                        onClose={() => setPicker(null)}
                        footer={
                            <>
                                <button onClick={() => setPicker(null)} className="h-8 px-4 rounded border border-gray-300 text-sm text-gray-700 hover:border-[#0f73f6] hover:text-[#0f73f6]">取消</button>
                                <button
                                    onClick={goStep2}
                                    disabled={picker.selected.length === 0}
                                    className="h-8 px-4 rounded bg-[#0f73f6] text-sm text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    下一步
                                </button>
                            </>
                        }
                    >
                        <StepBar step={1} />
                        <div className="mb-2 text-sm text-gray-500">已创建的全部计费项</div>
                        <div className="flex items-center justify-between mb-3">
                            <input
                                value={picker.keyword}
                                onChange={(e) => setPicker({ ...picker, keyword: e.target.value })}
                                placeholder="计费项名称搜索"
                                className="h-8 w-[200px] px-3 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f73f6]"
                            />
                            <div className="flex items-center gap-3">
                                <span className="text-sm text-gray-500">
                                    已选：{selectedItem ? <span className="text-[#0f73f6]">{selectedItem.name}</span> : <span className="text-gray-400">未选择</span>}
                                </span>
                                <button
                                    onClick={() => setNewCat({ name: "", identifier: "", unit: "1次", rule: "用量求和" })}
                                    className="h-8 px-4 rounded bg-[#0f73f6] text-white text-sm hover:bg-blue-700"
                                >
                                    + 新增计费项
                                </button>
                            </div>
                        </div>
                        <div className="max-h-[calc(100vh-340px)] overflow-auto">
                            <table className="w-full">
                                <thead className="bg-gray-50 border-y border-gray-200 sticky top-0">
                                    <tr>
                                        <th className={`${th} w-[40px]`}></th>
                                        <th className={th}>计费项名称</th>
                                        <th className={th}>标识符</th>
                                        <th className={th}>计费单位</th>
                                        <th className={th}>用量计费规则</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {list.length === 0 ? (
                                        <tr><td colSpan={5} className="py-12 text-center text-sm text-gray-400">暂无数据</td></tr>
                                    ) : list.map(c => {
                                        const added = addedIds.has(c.identifier);
                                        const checked = picker.selected.includes(c.identifier);
                                        return (
                                            <tr
                                                key={c.identifier}
                                                onClick={() => !added && toggleSel(c.identifier)}
                                                className={`border-b border-gray-100 ${added ? "text-gray-400 cursor-not-allowed" : checked ? "bg-blue-50 cursor-pointer" : "hover:bg-gray-50 cursor-pointer"}`}
                                            >
                                                <td className={td}>
                                                    <input type="radio" name="strategy-catalog-pick" checked={checked} disabled={added} onChange={() => toggleSel(c.identifier)} onClick={(e) => e.stopPropagation()} />
                                                </td>
                                                <td className={`${td} break-all ${added ? "!text-gray-400" : ""}`}>
                                                    {c.name}
                                                    {added && <span className="ml-2 px-1.5 py-0.5 rounded bg-gray-100 text-xs text-gray-500">已添加</span>}
                                                </td>
                                                <td className={`${td} break-all ${added ? "!text-gray-400" : ""}`}>{c.identifier}</td>
                                                <td className={`${td} ${added ? "!text-gray-400" : ""}`}>{c.unit}</td>
                                                <td className={`${td} ${added ? "!text-gray-400" : ""}`}>{c.rule}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </Drawer>
                );
            })()}

            {/* 添加计费项 - 第二步：设置价格与折扣 */}
            {picker && picker.step === 2 && (
                <Drawer
                    title={picker.editItem ? "编辑计费项" : "添加计费项"}
                    width="min(1200px, 96vw)"
                    onClose={() => setPicker(null)}
                    footer={
                        <>
                            <button onClick={() => setPicker(null)} className="h-8 px-4 rounded border border-gray-300 text-sm text-gray-700 hover:border-[#0f73f6] hover:text-[#0f73f6]">取消</button>
                            {!picker.editItem && (
                                <button onClick={() => setPicker({ ...picker, step: 1 })} className="h-8 px-4 rounded bg-[#0f73f6] text-sm text-white hover:bg-blue-700">上一步</button>
                            )}
                            <button onClick={confirmAdd} disabled={step2Invalid} className="h-8 px-4 rounded text-sm text-white bg-[#0f73f6] hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">确定</button>
                        </>
                    }
                >
                    <div className="space-y-4">
                        {picker.selected.map(id => {
                            const c = catalogOf(id);
                            const p = picker.prices[id];
                            const unitText = `元 / ${c.unit}`;
                            const numInput = (k: (typeof PRICE_KEYS)[number], ph: string, width = "w-[160px]") => (
                                <input
                                    value={p[k]}
                                    onChange={(e) => setPrice(id, { [k]: e.target.value })}
                                    placeholder={ph}
                                    className={`h-8 ${width} px-2.5 border rounded text-sm focus:outline-none ${p[k] !== "" && priceInvalid(p, k) ? "border-red-500" : "border-gray-300 focus:border-[#0f73f6]"}`}
                                />
                            );
                            const labelCls = "w-[96px] flex-shrink-0 text-sm text-gray-700 leading-8";
                            return (
                                <div key={id} className="border border-gray-300 rounded">
                                    {/* 计费项标题 */}
                                    <div className="flex items-center justify-between gap-4 px-4 py-3 bg-gray-50 border-b border-gray-200">
                                        <span className="text-sm text-gray-900">{c.name}（{c.unit}），{c.rule}</span>
                                        <button className="flex-shrink-0 text-sm text-[#0f73f6] hover:text-blue-700">定价说明</button>
                                    </div>

                                    <div className="px-4 py-4 space-y-4">
                                        {/* 定价方式 */}
                                        <div className="flex items-start">
                                            <span className={labelCls}><span className="text-red-500 mr-0.5">*</span>定价方式：</span>
                                            <div className="flex items-center gap-7 h-8 text-sm text-gray-700">
                                                {([["single", "用量单一报价"], ["tier", "用量阶梯报价"]] as const).map(([mode, label]) => (
                                                    <label key={mode} className="flex items-center gap-2 cursor-pointer">
                                                        <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${p.pricingMode === mode ? "border-[#0f73f6]" : "border-gray-400"}`}>
                                                            {p.pricingMode === mode && <span className="w-2 h-2 rounded-full bg-[#0f73f6]" />}
                                                        </span>
                                                        <input type="radio" name={`pricing-mode-${id}`} className="hidden" checked={p.pricingMode === mode} onChange={() => setPrice(id, { pricingMode: mode })} />
                                                        {label}
                                                    </label>
                                                ))}
                                            </div>
                                        </div>

                                        {/* 默认单价 */}
                                        <div className="flex items-start">
                                            <span className={labelCls}><span className="text-red-500 mr-0.5">*</span>默认单价：</span>
                                            <div className="flex-1 min-w-0 border border-gray-300 rounded px-4 py-3">
                                                <p className="mb-3 text-sm text-gray-500 leading-[1.8]">如果设置了标签，优先使用标签价格。否则取默认价格。或者，用量数据里缺少标签信息时，取默认价格。</p>
                                                <div className="flex flex-wrap items-center gap-x-10 gap-y-3">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm text-gray-700 whitespace-nowrap">官方标准价：</span>
                                                        {numInput("officialPrice", "请输入")}
                                                        <span className="text-sm text-gray-500 whitespace-nowrap">{unitText}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm text-gray-700 whitespace-nowrap">成本价：</span>
                                                        {numInput("costPrice", "请输入")}
                                                        <span className="text-sm text-gray-500 whitespace-nowrap">{unitText}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* 折扣方式 */}
                                        <div className="flex items-start">
                                            <span className={labelCls}><span className="text-red-500 mr-0.5">*</span>折扣方式：</span>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-7 h-8 text-sm text-gray-700">
                                                    {([["product", "遵循产品折扣"], ["group", "遵循分组折扣"], ["single", "单独设置折扣"]] as const).map(([src, label]) => {
                                                        const checked = p.discountSource === src;
                                                        // 折扣配置模块下添加/编辑：仅当前模块对应方式可选，其余方式置灰不可切换
                                                        const disabled = !!picker.lockSource && !checked;
                                                        return (
                                                            <label
                                                                key={src}
                                                                title={disabled ? "当前模块下仅可使用对应的折扣方式" : undefined}
                                                                className={`flex items-center gap-2 ${disabled ? "cursor-not-allowed text-gray-400" : picker.lockSource ? "cursor-default" : "cursor-pointer"}`}
                                                            >
                                                                <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${checked ? "border-[#0f73f6]" : disabled ? "border-gray-300 bg-gray-100" : "border-gray-400"}`}>
                                                                    {checked && <span className="w-2 h-2 rounded-full bg-[#0f73f6]" />}
                                                                </span>
                                                                <input type="radio" name={`discount-source-${id}`} className="hidden" checked={checked} disabled={disabled} onChange={() => !picker.lockSource && setPrice(id, { discountSource: src })} />
                                                                {label}
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                                {p.discountSource === "product" && !productDiscount && (
                                                    <div className="mt-1 text-xs text-red-500">当前产品尚未设置产品折扣，请先在「折扣配置」中设置产品折扣，或选择其他折扣方式</div>
                                                )}
                                                {p.discountSource === "group" && (
                                                    <div className="mt-2">
                                                        <select
                                                            value={p.discountGroup}
                                                            disabled={!!picker.lockSource && !!p.discountGroup}
                                                            onChange={(e) => setPrice(id, { discountGroup: e.target.value })}
                                                            className={`h-8 w-[280px] px-2.5 border border-gray-300 rounded text-sm bg-white focus:outline-none focus:border-[#0f73f6] disabled:bg-gray-100 disabled:cursor-not-allowed ${p.discountGroup ? "text-gray-900" : "text-gray-400"}`}
                                                        >
                                                            <option value="">请选择分组</option>
                                                            {groups.map(g => <option key={g.name} value={g.name} className="text-gray-900">{g.name}</option>)}
                                                        </select>
                                                        {groups.length === 0 && <div className="mt-1 text-xs text-gray-400">暂无分组，请先在「折扣配置」中新建分组</div>}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* 折扣设置：遵循产品/分组折扣时只读展示对应折扣；单独设置折扣时手动填写 */}
                                        {(() => {
                                            const resolved = resolveDiscount(p);
                                            const readonly = p.discountSource !== "single";
                                            return (
                                                <div className="flex items-start">
                                                    <span className={labelCls}>{!readonly && <span className="text-red-500 mr-0.5">*</span>}折扣设置：</span>
                                                    <div className={`flex-1 min-w-0 border border-gray-300 rounded px-4 py-3 ${readonly ? "bg-gray-50" : ""}`}>
                                                        {readonly && (
                                                            <p className="mb-3 text-sm text-gray-500">
                                                                {resolved
                                                                    ? `该计费项遵循${resolved.label}，不可单独设置；如需调整请修改${resolved.label}。`
                                                                    : p.discountSource === "group" ? "请先选择折扣分组，选择后展示该分组的折扣。" : "当前产品尚未设置产品折扣。"}
                                                            </p>
                                                        )}
                                                        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                                                            {DISCOUNT_COLUMNS.map(dc => (
                                                                <div key={dc.field} className="flex items-center gap-2">
                                                                    <span className={`text-sm whitespace-nowrap ${readonly ? "text-gray-400" : "text-gray-700"}`}>{dc.label.replace("（折）", "")}：</span>
                                                                    {readonly ? (
                                                                        <input
                                                                            disabled
                                                                            value={resolved ? resolved.values[dc.field].toFixed(2) : "--"}
                                                                            className="h-8 w-[100px] px-2.5 border border-gray-200 rounded text-sm bg-gray-100 text-gray-400 cursor-not-allowed"
                                                                        />
                                                                    ) : numInput(dc.field, "10.00", "w-[100px]")}
                                                                    <span className={`text-sm ${readonly ? "text-gray-400" : "text-gray-500"}`}>折</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })()}

                                        {/* 生效时间：仅编辑计费项时设置 */}
                                        {picker.editItem && (
                                            <EffectiveTimeField
                                                value={p.effectiveTime ?? ""}
                                                min={p.effectiveMin ?? ""}
                                                onChange={(v) => setPrice(id, { effectiveTime: v })}
                                                labelCls={labelCls}
                                            />
                                        )}
                                    </div>

                                    {/* 可用区价格表 */}
                                    <table className="w-full border-t border-gray-200">
                                        <thead className="bg-gray-100">
                                            <tr>
                                                <th className={`${th} whitespace-nowrap`}>可用区</th>
                                                <th className={`${th} whitespace-nowrap`}>标识</th>
                                                <th className={`${th} whitespace-nowrap`}>
                                                    <div>单价（元）</div>
                                                    <div className="mt-1 flex items-center gap-4 text-xs font-normal text-red-500">
                                                        <span>官方标准价 = 系数 * 默认官方标准价</span>
                                                        <span>成本价 = 系数 * 默认成本价</span>
                                                    </div>
                                                </th>
                                                <th className={`${th} whitespace-nowrap`}>官方折扣</th>
                                                <th className={`${th} whitespace-nowrap`}>VIP折扣</th>
                                                <th className={`${th} whitespace-nowrap`}>SVIP折扣</th>
                                                <th className={`${th} whitespace-nowrap`}>内部折扣</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            <tr><td colSpan={7} className="py-10 text-center text-sm text-gray-400">暂无数据</td></tr>
                                        </tbody>
                                    </table>
                                </div>
                            );
                        })}
                    </div>
                </Drawer>
            )}

            {/* 新增计费项（写入计费项库） */}
            {newCat && (
                <Modal
                    title="新增计费项"
                    width={520}
                    onClose={() => setNewCat(null)}
                    onOk={saveNewCat}
                    okDisabled={Object.keys(newCatErrors).length > 0}
                >
                    <div className="space-y-4">
                        {([["计费项名称", "name"], ["标识符", "identifier"]] as const).map(([label, key]) => (
                            <div key={key}>
                                <label className="block mb-1.5 text-sm text-gray-700"><span className="text-red-500 mr-0.5">*</span>{label}</label>
                                <input value={newCat[key]} onChange={(e) => setNewCat({ ...newCat, [key]: e.target.value })} className={inputCls(newCat[key] !== "" ? newCatErrors[key] : undefined)} />
                                {newCat[key] !== "" && newCatErrors[key] && <div className="mt-1 text-xs text-red-500">{newCatErrors[key]}</div>}
                            </div>
                        ))}
                        {([["计费单位", "unit", UNITS], ["用量计费规则", "rule", RULES]] as const).map(([label, key, opts]) => (
                            <div key={key}>
                                <label className="block mb-1.5 text-sm text-gray-700"><span className="text-red-500 mr-0.5">*</span>{label}</label>
                                <select value={newCat[key]} onChange={(e) => setNewCat({ ...newCat, [key]: e.target.value })} className={`${inputCls()} bg-white`}>
                                    {opts.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            </div>
                        ))}
                    </div>
                </Modal>
            )}

            {/* 编辑计费项 */}
            {form && (
                <Modal
                    title={form.id === 0 ? "添加计费项" : "编辑计费项"}
                    width={720}
                    onClose={() => setForm(null)}
                    onOk={saveForm}
                    okDisabled={Object.keys(formErrors).length > 0}
                >
                    <div className="grid grid-cols-2 gap-x-5 gap-y-4">
                        <div className="col-span-2">{field("计费项名称", "name")}</div>
                        {field("计费项标识", "identifier")}
                        {select("出账周期", "cycle", ["小时", "天", "月"])}
                        {field("官方标准价", "officialPrice", true, "元")}
                        {field("成本价", "costPrice", true, "元")}
                        {select("计价单位", "unit", UNITS)}
                        {field("标签名称", "tagName", false)}
                        {field("标签值", "tagValue", false)}
                        {DISCOUNT_COLUMNS.map(c => <div key={c.field}>{field(c.label, c.field, true, "折")}</div>)}
                        <div className="flex items-center gap-2 pt-6">
                            <button
                                onClick={() => setForm({ ...form, showOnPricing: !form.showOnPricing })}
                                className={`relative w-10 h-5 rounded-full transition-colors ${form.showOnPricing ? "bg-[#0f73f6]" : "bg-gray-300"}`}
                            >
                                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${form.showOnPricing ? "left-[22px]" : "left-0.5"}`} />
                            </button>
                            <span className="text-sm text-gray-700">在定价页展示</span>
                        </div>
                    </div>
                </Modal>
            )}

            {/* 移除确认 */}
            {removing && (
                <Modal
                    title="移除计费项"
                    width={460}
                    onClose={() => setRemoving(null)}
                    onOk={() => {
                        onItemsChange(items.filter(i => i.id !== removing.id));
                        removePendingConfig(`item:${removing.id}`);
                        toast("计费项已移除");
                        setRemoving(null);
                    }}
                    okText="确认移除"
                    danger
                >
                    <div className="flex items-start gap-3">
                        <svg className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="9" strokeWidth={2} />
                            <path strokeLinecap="round" strokeWidth={2} d="M12 7v6M12 16.5v.5" />
                        </svg>
                        <div className="text-sm text-gray-700">
                            确认移除计费项「<span className="text-gray-900 font-medium">{removing.name}</span>」？移除后该计费项的价格与折扣设置将一并删除。
                        </div>
                    </div>
                </Modal>
            )}

            {/* Toast */}
            {toastMsg && (
                <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 px-4 py-2.5 rounded-md bg-gradient-to-r from-green-50 to-white border border-green-200 shadow-lg text-sm text-gray-800">
                    <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                    {toastMsg}
                </div>
            )}
        </div>
    );
}
