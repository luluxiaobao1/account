"use client";
import React, { useMemo, useState } from "react";

// ===== 客户配额 =====
// 说明：默认配额为平台各产品的默认使用额度；若某客户被单独设置过配额，则调整默认配额不影响该客户。
type DefaultQuotaRow = { name: string; identifier: string; region: string; value: string; unit: string };

type QuotaProduct = {
    defaults?: DefaultQuotaRow[];
    id: number;
    name: string;
    identifier: string;
    status: "online" | "offline";
    defaultQuota: string;
    quotaDesc: string;
    updateTime: string;
};

const INITIAL_QUOTA_PRODUCTS: QuotaProduct[] = [
    {
        id: 1,
        name: "KV数据库 ZestKV",
        identifier: "pika_cloud",
        status: "online",
        defaultQuota: "0",
        quotaDesc: "",
        updateTime: "1970-01-01 08:00:00",
    },
    {
        id: 2,
        name: "测试产品(边缘计算)",
        identifier: "zie",
        status: "offline",
        defaultQuota: "0",
        quotaDesc: "",
        updateTime: "1970-01-01 08:00:00",
    },
    {
        id: 3,
        name: "云数据库 MySQL",
        identifier: "mysql_cloud",
        status: "online",
        defaultQuota: "0",
        quotaDesc: "",
        updateTime: "1970-01-01 08:00:00",
    },
    {
        id: 4,
        name: "测试产品",
        identifier: "imi",
        status: "online",
        defaultQuota: "0",
        quotaDesc: "",
        updateTime: "1970-01-01 08:00:00",
    },
    {
        id: 5,
        name: "云监控",
        identifier: "monitor",
        status: "online",
        defaultQuota: "0",
        quotaDesc: "",
        updateTime: "1970-01-01 08:00:00",
    },
    {
        id: 6,
        name: "消息推送 QPush",
        identifier: "qpush",
        status: "online",
        defaultQuota: "0",
        quotaDesc: "",
        updateTime: "1970-01-01 08:00:00",
    },
    {
        id: 7,
        name: "测试产品22",
        identifier: "ces_sign",
        status: "online",
        defaultQuota: "配额验收 北京1区 79.00/页；配额验收2 北京1区 89.00/次；配额验收3 北京1区 99.00/个；配额验收4 北京1区 109.00/字",
        defaults: ["页（pages）", "次（times）", "个（one）", "字（zi）"].map((unit, index) => ({
            name: index ? '配额验收' + (index + 1) : '配额验收', identifier: 'test12220' + (index + 1),
            region: '北京1区', value: (79 + index * 10).toFixed(2), unit,
        })),
        quotaDesc: "配额1",
        updateTime: "2025-12-22 19:46:18",
    },
    {
        id: 8,
        name: "统一控制台",
        identifier: "orka",
        status: "online",
        defaultQuota: "0",
        quotaDesc: "",
        updateTime: "1970-01-01 08:00:00",
    },
    {
        id: 9,
        name: "对象存储 OSS",
        identifier: "oss_cloud",
        status: "online",
        defaultQuota: "0",
        quotaDesc: "",
        updateTime: "1970-01-01 08:00:00",
    },
    {
        id: 10,
        name: "容器服务 K8s",
        identifier: "k8s_cloud",
        status: "offline",
        defaultQuota: "0",
        quotaDesc: "",
        updateTime: "1970-01-01 08:00:00",
    },
];

const pad = (n: number) => String(n).padStart(2, "0");
const formatTime = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

const CloseIcon = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
);

type QuotaOwner = { id: string; name: string };
type QuotaRow = { template: string; value: string };
type QuotaSetting = { entries: QuotaRow[]; time: string };
const quotaId = (row: DefaultQuotaRow) => JSON.stringify([row.identifier, row.region]);
const describeQuota = (row: DefaultQuotaRow, value: string) =>
    [row.name, row.region, value + '/' + row.unit.split('（')[0]].join(' ');
const quotaKey = (scope: string, ownerId: string, productId: number) => scope + ':' + ownerId + ':' + productId;
export function useQuotaData() {
    const [products, setProducts] = useState(INITIAL_QUOTA_PRODUCTS);
    const [overrides, setOverrides] = useState<Record<string, QuotaSetting>>(() => {
        const template = quotaId(INITIAL_QUOTA_PRODUCTS.find(item => item.identifier === 'ces_sign')!.defaults![0]);
        return {
            'inner:100000001:7': { entries: [{ template, value: '79.00' }], time: '2025-12-22 19:46:18' },
            'outer:200000101:7': { entries: [{ template, value: '79.00' }], time: '2026-04-20 17:21:29' },
            'outer:200000102:7': { entries: [{ template, value: '100.00' }], time: '2025-12-22 18:29:42' },
        };
    });
    return { products, setProducts, overrides, setOverrides };
}
type QuotaData = ReturnType<typeof useQuotaData>;

const customerContacts: Record<string, { nickname: string; phone: string }> = {
    "200000101": { nickname: "星河", phone: "13800000101" },
    "200000102": { nickname: "云帆", phone: "13800000102" },
    "200000103": { nickname: "极光", phone: "13800000103" },
};

type QuotaEditTarget = { owner: QuotaOwner; item: QuotaProduct; entries: QuotaRow[] };
const emptyEntry = { template: '', value: '' };
function CustomerQuotaDrawer({ data, owners, scope, editing, onSave, onClose }: {
    data: QuotaData;
    owners: QuotaOwner[];
    scope: string;
    editing?: QuotaEditTarget;
    onSave: (key: string, entries: QuotaRow[]) => void;
    onClose: () => void;
}) {
    const drawer = React.useRef<HTMLDialogElement>(null);
    const defaultOwner = editing?.owner ?? (scope === 'inner' ? owners[0] : undefined);
    const [query, setQuery] = useState(defaultOwner ? defaultOwner.name + '（' + defaultOwner.id + '）' : '');
    const [ownerId, setOwnerId] = useState(defaultOwner?.id ?? '');
    const [productId, setProductId] = useState(editing?.item.id ?? 0);
    const [open, setOpen] = useState(false);
    const [quotaRows, setQuotaRows] = useState<QuotaRow[]>(editing?.entries ?? [emptyEntry]);
    const [error, setError] = useState("");
    React.useEffect(() => {
        const element = drawer.current!;
        element.showModal();
        return () => element.close();
    }, []);
    const matches = owners.filter(owner => {
        const contact = customerContacts[owner.id];
        return [owner.name, owner.id, contact?.nickname, contact?.phone].some(value => value?.toLowerCase().includes(query.trim().toLowerCase()));
    });
    const options = data.products.find(item => item.id === productId)?.defaults ?? [];
    const key = quotaKey(scope, ownerId, productId);
    const duplicate = !editing && !!data.overrides[key];
    const field = "h-8 w-full rounded-lg border border-gray-200 px-3 shadow-sm placeholder:text-gray-300 focus:outline-none focus:border-blue-500";
    return (
        <dialog ref={drawer} aria-label="客户配额管理" onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}
            className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-[1000px] max-w-full animate-slide-in-right bg-white text-sm text-gray-600 shadow-xl backdrop:bg-black/30">
            <form className="flex h-full flex-col" onSubmit={event => {
                event.preventDefault();
                if (!ownerId) return setError('请选择租户');
                if (!productId) return setError('请选择产品');
                if (duplicate || !options.length) return;
                if (quotaRows.some(row => !row.template || !row.value)) return setError('请完整填写配额配置');
                onSave(key, quotaRows);
            }}>
                <header className="flex shrink-0 items-center justify-between border-b px-5 py-[18px] text-gray-900">
                    <h3 className="text-base font-semibold">客户配额管理</h3>
                    <button type="button" aria-label="关闭抽屉" onClick={onClose} className="p-1"><CloseIcon /></button>
                </header>
                <div className="grid flex-1 grid-cols-[88px_minmax(0,1fr)] content-start gap-x-3 gap-y-7 overflow-y-auto px-2.5 py-1.5 [&>label]:text-right [&>label]:leading-8">
                    <label htmlFor="quota-customer"><span className="text-red-500">* </span>选择租户：</label>
                    <div className="relative" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
                        <input id="quota-customer" disabled={!!editing} autoComplete="off" aria-required="true" className={`${field} disabled:bg-gray-50 disabled:text-gray-400`} placeholder="请输入租户名称、UID、手机号或昵称查找" value={query}
                            onClick={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOwnerId(""); setOpen(true); setError(""); }} />
                        {open && <div className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border bg-white py-1 shadow-lg">
                            {!matches.length && <p className="px-3 py-2 text-gray-400">未找到可配置的客户</p>}
                            {matches.map(owner => <button type="button" key={owner.id} className="block w-full px-3 py-2 text-left hover:bg-blue-50" onMouseDown={event => event.preventDefault()} onClick={() => {
                                setOwnerId(owner.id); setQuery(owner.name + '（' + owner.id + '）'); setOpen(false); setError('');
                            }}>{owner.name} · {owner.id} {customerContacts[owner.id]?.phone}</button>)}
                        </div>}
                    </div>
                    <label htmlFor="quota-product"><span className="text-red-500">* </span>选择产品：</label>
                    <select id="quota-product" disabled={!!editing} className={field + ' bg-white disabled:bg-gray-50 disabled:text-gray-400'} value={productId}
                        onChange={event => { setProductId(Number(event.target.value)); setQuotaRows([emptyEntry]); setError(''); }}>
                        <option value={0}>请选择产品</option>
                        {data.products.map(item => <option key={item.id} value={item.id}>{item.name}（{item.identifier}）</option>)}
                    </select>
                    <label><span className="text-red-500">* </span>配额配置：</label>
                    <div className="space-y-3">
                        {duplicate ? <p className="leading-8 text-red-500">该租户已配置此产品，请在列表中编辑。</p> : productId && !options.length ?
                            <p className="leading-8">该产品尚未设置默认配额，请先在「产品管理 → 产品配额」中配置。</p> : <>
                            {quotaRows.map((row, index) => {
                                const selected = options.find(option => quotaId(option) === row.template);
                                const update = (entry: QuotaRow) => {
                                    setQuotaRows(previous => previous.map((current, position) => position === index ? entry : current));
                                    setError('');
                                };
                                return <div key={index} className="flex flex-wrap items-center gap-2">
                                    <select aria-label="已配置配额" disabled={!productId} value={row.template} className={field + ' max-w-[320px] bg-white disabled:bg-gray-50'}
                                        onChange={event => update({ template: event.target.value, value: '' })}>
                                        <option value="">选择配额</option>
                                        {options.map(option => <option key={quotaId(option)} value={quotaId(option)}
                                            disabled={quotaRows.some(other => other !== row && other.template === quotaId(option))}>
                                            {option.name}（{option.identifier}） {option.region}
                                        </option>)}
                                    </select>
                                    <input aria-label="配额具体数值" type="number" min="0" step="0.01" disabled={!selected} value={row.value} placeholder="请输入数值"
                                        onChange={event => update({ ...row, value: event.target.value })} className={field + ' max-w-[180px]'} />
                                    <input aria-label="配额单位" disabled value={selected?.unit ?? ''} placeholder="单位" className={field + ' max-w-[190px] bg-gray-50'} />
                                    {quotaRows.length > 1 && <button type="button" className="text-blue-600" onClick={() => setQuotaRows(quotaRows.filter((_, position) => position !== index))}>删除</button>}
                                </div>;
                            })}
                            <button type="button" disabled={quotaRows.length >= options.length} className="text-blue-600 disabled:text-gray-400" onClick={() => setQuotaRows([...quotaRows, emptyEntry])}>+ 添加配额</button>
                        </>}
                    </div>
                    {error && <p role="alert" className="col-start-2 text-red-500">{error}</p>}
                </div>
                <footer className="flex shrink-0 justify-end gap-4 border-t px-5 py-3">
                    <button type="button" onClick={onClose} className="h-8 rounded-lg border border-gray-300 px-4 text-gray-900">取 消</button>
                    <button disabled={duplicate || !options.length} className="disabled:opacity-50 h-8 rounded-lg bg-[#006bff] px-4 text-white hover:bg-blue-600">确 定</button>
                </footer>
            </form>
        </dialog>
    );
}

export function CustomerQuotaSettings({ enterprises, tenants, data, initialProduct }: { enterprises: QuotaOwner[]; tenants: QuotaOwner[]; data: QuotaData; initialProduct: string }) {
    const [scope, setScope] = useState<'inner' | 'outer'>(initialProduct && tenants.length ? 'outer' : 'inner');
    const [productFilter, setProductFilter] = useState(initialProduct);
    const [ownerFilter, setOwnerFilter] = useState('');
    const [drawer, setDrawer] = useState<'add' | QuotaEditTarget | null>(null);
    const { products, overrides, setOverrides } = data;
    const owners = scope === 'inner' ? enterprises : tenants;
    const rows = owners.filter(owner => !ownerFilter || owner.id === ownerFilter).flatMap(owner => products.flatMap(item => {
        const key = quotaKey(scope, owner.id, item.id);
        const setting = overrides[key];
        if (!setting || (productFilter && item.identifier !== productFilter)) return [];
        const quota = setting.entries.map(entry => {
            const option = item.defaults?.find(row => quotaId(row) === entry.template);
            return option ? describeQuota(option, entry.value) : '';
        }).join('；');
        return [{ owner, item, setting: { ...setting, quota }, key }];
    }));
    const selectStyle = "h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 focus:outline-none focus:border-blue-500";
    const saveSetting = (key: string, entries: QuotaRow[]) => {
        setOverrides(previous => ({ ...previous, [key]: { entries, time: formatTime(new Date()) } }));
        if (drawer === 'add') { setOwnerFilter(''); setProductFilter(''); }
        setDrawer(null);
    };
    return <div className="min-w-0 flex-1 bg-gray-50">
        <header className="border-b border-gray-200 bg-white px-6 pt-4">
            <h2 className="text-base font-medium text-gray-900">客户配额</h2>
            <div className="flex gap-6">
                {(["inner", "outer"] as const).map(tab => tab === "outer" && !tenants.length ? null : <button key={tab} onClick={() => { setScope(tab); setOwnerFilter(""); setDrawer(null); }} className={`border-b-2 px-1 py-3 text-sm font-medium ${scope === tab ? "border-[#006bff] text-[#006bff]" : "border-transparent text-gray-600"}`}>{tab === "inner" ? "企业内" : "企业外"}</button>)}
            </div>
        </header>
        <section className="m-6 overflow-hidden rounded-lg border border-gray-200 bg-white">
            <div className="flex flex-wrap items-center gap-3 p-5">
                <select aria-label="选择客户" value={ownerFilter} onChange={event => setOwnerFilter(event.target.value)} className={selectStyle}><option value="">全部{scope === "inner" ? "内部企业" : "外部租户"}</option>{owners.map(owner => <option key={owner.id} value={owner.id}>{owner.name}（{owner.id}）</option>)}</select>
                <select aria-label="选择产品" value={productFilter} onChange={event => setProductFilter(event.target.value)} className={selectStyle}><option value="">全部产品</option>{products.map(item => <option key={item.id} value={item.identifier}>{item.name}</option>)}</select>
                <button onClick={() => setDrawer('add')} className="ml-auto h-9 rounded-lg bg-[#006bff] px-4 text-sm text-white hover:bg-blue-600">新增客户配额设置</button>
            </div>
            <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm text-gray-600">
                <thead className="border-y border-gray-200 bg-gray-50 text-gray-700"><tr>{[scope === "inner" ? "内部企业" : "外部租户", "产品", "配额设置", "更新时间", "操作"].map(column => <th key={column} className="whitespace-nowrap px-4 py-3 font-medium">{column}</th>)}</tr></thead>
                <tbody>{!rows.length && <tr><td colSpan={5} className="py-16 text-center text-gray-400">暂无单独设置的客户配额</td></tr>}{rows.map(({ owner, item, setting, key }) => <tr key={key} className="border-b border-gray-100 hover:bg-[#f5f9fe]"><td className="px-4 py-4">{owner.name}<div className="text-xs text-gray-400">{owner.id}</div></td><td className="px-4 py-4">{item.name}<div className="text-xs text-gray-400">{item.identifier}</div></td><td className="max-w-[360px] truncate px-4 py-4" title={setting.quota}>{setting.quota}</td><td className="whitespace-nowrap px-4 py-4">{setting.time}</td><td className="space-x-3 whitespace-nowrap px-4 py-4 text-[#006bff]"><button onClick={() => setDrawer({ owner, item, entries: setting.entries })}>编辑</button><button onClick={() => { if (window.confirm("确定移除该客户配额设置吗？")) setOverrides(previous => { const next = { ...previous }; delete next[key]; return next; }); }}>移除</button></td></tr>)}</tbody>
            </table></div>
        </section>
        {drawer && <CustomerQuotaDrawer data={data} owners={owners} scope={scope} editing={drawer === 'add' ? undefined : drawer}
            onClose={() => setDrawer(null)} onSave={saveSetting} />}
    </div>;
}

export default function CustomerQuota({ title, data, tenants, onViewCustomers }: {
    title: string; data: QuotaData; tenants: QuotaOwner[]; onViewCustomers: (identifier: string) => void;
}) {
    const { products, setProducts, setOverrides } = data;
    const [productFilter, setProductFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    // 默认配额抽屉
    const [defaultQuotaTarget, setDefaultQuotaTarget] = useState<QuotaProduct | null>(null);
    const [defaultQuotaForm, setDefaultQuotaForm] = useState({ quota: "", desc: "" });
    const [defaultQuotaRows, setDefaultQuotaRows] = useState<DefaultQuotaRow[]>([]);

    // 轻量提示
    const [toast, setToast] = useState("");

    const showToast = (msg: string) => {
        setToast(msg);
        window.setTimeout(() => setToast(""), 2000);
    };

    const filteredProducts = useMemo(() => {
        return products.filter(p => {
            const matchProduct = productFilter === "all" || p.identifier === productFilter;
            const day = p.updateTime.slice(0, 10);
            const matchStart = !startDate || day >= startDate;
            const matchEnd = !endDate || day <= endDate;
            return matchProduct && (statusFilter === 'all' || p.status === statusFilter) && matchStart && matchEnd;
        });
    }, [products, productFilter, statusFilter, startDate, endDate]);

    const openDefaultQuota = (p: QuotaProduct) => {
        setDefaultQuotaTarget(p);
        setDefaultQuotaForm({ quota: p.defaultQuota, desc: p.quotaDesc });
        setDefaultQuotaRows(p.defaults ?? [{ name: '', identifier: '', region: '', value: '', unit: '' }]);
    };

    const saveDefaultQuota = () => {
        if (!defaultQuotaTarget) return;
        const now = formatTime(new Date());
        const defaults = defaultQuotaRows.map(row => ({ ...row, name: row.name.trim(), identifier: row.identifier.trim(), region: row.region.trim() }));
        if (defaults.some(row => !row.name || !row.identifier || !row.region || !row.value || !row.unit || Number(row.value) < 0)) return showToast('请完整填写配额配置，数值不能为负');
        const ids = new Set(defaults.map(quotaId));
        if (ids.size !== defaults.length) return showToast('同一可用区的配额标识不能重复');
        const quota = defaults.map(row => describeQuota(row, row.value)).join('；');
        setOverrides(previous => {
            const next = { ...previous };
            for (const [key, setting] of Object.entries(previous)) {
                if (!key.endsWith(':' + defaultQuotaTarget.id)) continue;
                const entries = setting.entries.filter(entry => ids.has(entry.template));
                if (entries.length) next[key] = { ...setting, entries };
                else delete next[key];
            }
            return next;
        });
        setProducts(prev => prev.map(p => p.id === defaultQuotaTarget.id
            ? { ...p, defaults, defaultQuota: quota, quotaDesc: defaultQuotaForm.desc, updateTime: now }
            : p));
        setDefaultQuotaTarget(null);
        showToast("默认配额已更新");
    };

    return (
        <div className="flex-1 bg-gray-50 overflow-auto">
            {/* 页面标题 */}
            <div className="px-6 pt-4 pb-3 bg-white border-b border-gray-200">
                <h2 className="text-base font-medium text-gray-900">{title}</h2>
            </div>

            <div className="p-6">
                <div className="bg-white rounded-lg border border-gray-200">
                    {/* 筛选栏 + 说明 */}
                    <div className="flex items-start justify-between gap-6 px-5 py-4 flex-wrap">
                        <div className="flex items-center gap-3 flex-wrap">
                            <select
                                value={productFilter}
                                onChange={(e) => setProductFilter(e.target.value)}
                                className="h-9 w-[280px] border border-gray-200 rounded-lg px-3 text-sm text-gray-700 focus:outline-none focus:border-blue-500"
                            >
                                <option value="all">请选择产品</option>
                                {products.map(p => (
                                    <option key={p.id} value={p.identifier}>{p.name}（{p.identifier}）</option>
                                ))}
                            </select>

                            <select aria-label="产品上线状态" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}
                                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 focus:border-blue-500 focus:outline-none">
                                <option value="all">全部上线状态</option>
                                <option value="online">已上线</option>
                                <option value="offline">已下线</option>
                            </select>
                            {/* 创建日期区间 */}
                            <div className="flex items-center gap-2 h-9 border border-gray-200 rounded-lg px-3">
                                <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    title="创建日期（开始）"
                                    className="w-[130px] text-sm text-gray-700 focus:outline-none"
                                />
                                <span className="text-sm text-gray-400">至</span>
                                <input
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    title="创建日期（结束）"
                                    className="w-[130px] text-sm text-gray-700 focus:outline-none"
                                />
                            </div>
                        </div>

                        <p className="text-[13px] leading-[1.9] text-gray-500 max-w-[520px]">
                            默认配额：平台客户各产品的默认使用额度。
                            <br />
                            注：如果单独为客户设置过配额，再调整默认配额，对应客户的配额还是单独设置的额度。
                        </p>
                    </div>

                    {/* 列表 */}
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[1080px]">
                            <thead>
                                <tr className="bg-gray-50 border-y border-gray-200">
                                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-700 min-w-[200px]">产品名称</th>
                                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-700 min-w-[140px]">产品标识</th>
                                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-700 w-[110px]">产品状态</th>
                                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-700 min-w-[200px]">默认配额</th>
                                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-700 w-[170px]">单独设置配额的用户</th>
                                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-700 w-[190px]">最近更新的时间</th>
                                    <th className="text-left py-3 px-4 text-sm font-medium text-gray-700 min-w-[140px]">配额说明</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredProducts.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="py-16 text-center text-sm text-gray-400">暂无数据</td>
                                    </tr>
                                ) : filteredProducts.map(p => (
                                    <tr key={p.id} className="border-b border-gray-100 hover:bg-[#f5f9fe] transition-colors">
                                        <td className="py-3 px-4 text-sm text-gray-700">{p.name}</td>
                                        <td className="py-3 px-4 text-sm text-gray-600">{p.identifier}</td>
                                        <td className="py-3 px-4 text-sm text-gray-600">{p.status === "online" ? "已上线" : "已下线"}</td>
                                        <td className="py-3 px-4 text-sm">
                                            <button
                                                onClick={() => openDefaultQuota(p)}
                                                title={p.defaultQuota}
                                                className="text-[#006bff] hover:text-blue-700 hover:underline max-w-[260px] truncate align-bottom"
                                            >
                                                {p.defaultQuota}
                                            </button>
                                        </td>
                                        <td className="py-3 px-4 text-sm">
                                            <button
                                                onClick={() => onViewCustomers(p.identifier)}
                                                disabled={!tenants.length}
                                                title={tenants.length ? '查看该产品的企业外客户配额' : '未开启多企业'}
                                                className="text-[#006bff] hover:underline disabled:text-gray-400"
                                            >
                                                {tenants.filter(owner => data.overrides[quotaKey('outer', owner.id, p.id)]).length}
                                            </button>
                                        </td>
                                        <td className="py-3 px-4 text-sm text-gray-600 whitespace-nowrap">{p.updateTime}</td>
                                        <td className="py-3 px-4 text-sm text-gray-600">
                                            <span className="block max-w-[200px] truncate" title={p.quotaDesc}>{p.quotaDesc}</span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* 底部统计 */}
                    <div className="px-5 py-3 border-t border-gray-100 text-sm text-gray-500">
                        共 {filteredProducts.length} 个产品
                        {filteredProducts.length !== products.length && `（全部 ${products.length} 个）`}
                    </div>
                </div>
            </div>

            {/* 设置默认配额抽屉 */}
            {defaultQuotaTarget && (
                <div className="fixed inset-0 z-50">
                    <div className="absolute inset-0 bg-black/40" onClick={() => setDefaultQuotaTarget(null)} />
                    <div className="absolute right-0 top-0 bottom-0 w-[1180px] max-w-[98vw] bg-white text-sm text-gray-600 shadow-xl flex flex-col">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0">
                            <div>
                                <h3 className="text-base font-semibold text-gray-900">默认配额管理</h3>
                                <p className="mt-1 text-sm text-gray-400">{defaultQuotaTarget.name}（{defaultQuotaTarget.identifier}）</p>
                            </div>
                            <button onClick={() => setDefaultQuotaTarget(null)} className="text-gray-400 hover:text-gray-600">
                                <CloseIcon />
                            </button>
                        </div>
                        <div className="flex-1 overflow-auto px-8 py-5 space-y-5">
                            <div className="grid grid-cols-[88px_minmax(0,1fr)] items-start gap-x-3 gap-y-4">
                                <label className="pt-2 text-right text-sm text-gray-600"><span className="text-red-500">* </span>选择客户：</label>
                                <div className="h-10 rounded-lg border bg-gray-50 px-3 py-2 text-sm text-gray-400">平台通用配置适用所有客户（单独设置配额的客户除外）</div>
                                <label className="pt-2 text-right text-sm text-gray-600"><span className="text-red-500">* </span>选择产品：</label>
                                <div className="h-10 rounded-lg border bg-gray-50 px-3 py-2 text-sm text-gray-400">{defaultQuotaTarget.name}（{defaultQuotaTarget.identifier}）</div>
                                <label className="pt-2 text-right text-sm text-gray-600">配额说明：</label>
                                <textarea value={defaultQuotaForm.desc} onChange={(e) => setDefaultQuotaForm({ ...defaultQuotaForm, desc: e.target.value })} maxLength={100} rows={3} placeholder="请输入配额说明" className="w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
                                <label className="pt-2 text-right text-sm text-gray-600"><span className="text-red-500">* </span>配额配置：</label>
                                <div className="space-y-2">
                                    {defaultQuotaRows.map((row, index) => <div key={index} className="flex flex-wrap items-center gap-2">
                                        <input aria-label="配额名称" value={row.name} placeholder="配额名称" onChange={e => { const next = [...defaultQuotaRows]; next[index] = { ...row, name: e.target.value }; setDefaultQuotaRows(next); }} className="h-9 w-[150px] rounded-lg border px-3 text-sm" />
                                        <input aria-label="配额标识" value={row.identifier} placeholder="配额标识" onChange={e => { const next = [...defaultQuotaRows]; next[index] = { ...row, identifier: e.target.value }; setDefaultQuotaRows(next); }} className="h-9 w-[150px] rounded-lg border px-3 text-sm" />
                                        <input aria-label="可用区" value={row.region} placeholder="可用区" onChange={e => { const next = [...defaultQuotaRows]; next[index] = { ...row, region: e.target.value }; setDefaultQuotaRows(next); }} className="h-9 w-[150px] rounded-lg border px-3 text-sm" />
                                        <input aria-label="配额数值" type="number" min="0" step="0.01" value={row.value} placeholder="数值" onChange={e => { const next = [...defaultQuotaRows]; next[index] = { ...row, value: e.target.value }; setDefaultQuotaRows(next); }} className="h-9 w-[120px] rounded-lg border px-3 text-sm" />
                                        <select aria-label="单位" value={row.unit} onChange={e => { const next = [...defaultQuotaRows]; next[index] = { ...row, unit: e.target.value }; setDefaultQuotaRows(next); }} className="h-9 w-[140px] rounded-lg border px-2 text-sm"><option value="">单位</option><option>页（pages）</option><option>次（times）</option><option>个（one）</option><option>字（zi）</option></select>
                                        {index > 0 && <button type="button" className="text-blue-600" onClick={() => setDefaultQuotaRows(defaultQuotaRows.filter((_, rowIndex) => rowIndex !== index))}>删除</button>}
                                    </div>)}
                                    <button type="button" className="text-blue-600" onClick={() => setDefaultQuotaRows([...defaultQuotaRows, { name: "", identifier: "", region: "", value: "", unit: "" }])}>+ 添加配额（{defaultQuotaRows.length}/100）</button>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-200 bg-gray-50 flex-shrink-0">
                            <button
                                onClick={() => setDefaultQuotaTarget(null)}
                                className="px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                            >
                                取消
                            </button>
                            <button
                                onClick={saveDefaultQuota}
                                className="px-4 py-2 bg-[#006bff] text-white rounded-lg text-sm hover:bg-blue-600 transition-colors"
                            >
                                确定
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 轻量提示 */}
            {toast && (
                <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[80] px-4 py-2 rounded-lg bg-gray-800/90 text-white text-sm shadow-lg">
                    {toast}
                </div>
            )}
        </div>
    );
}
