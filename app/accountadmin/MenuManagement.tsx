"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

type MenuNode = {
    id: number;
    parentId: number | null;
    name: string;
    sort: number;
    enabled: boolean;
    locked?: boolean;
};

type MenuDialog = {
    mode: "create" | "edit";
    nodeId?: number;
    parentId: number | null;
    name: string;
    sort: string;
    enabled: boolean;
};

const INITIAL_MENUS: MenuNode[] = [
    { id: 109, parentId: null, name: "运营管理", sort: 100, enabled: false },
    { id: 30, parentId: null, name: "运营管理", sort: 90, enabled: true },
    { id: 31, parentId: 30, name: "客户管理", sort: 100, enabled: true },
    { id: 89, parentId: null, name: "售后管理", sort: 85, enabled: true },
    { id: 90, parentId: 89, name: "售后工单", sort: 100, enabled: true },
    { id: 125, parentId: null, name: "消息通知", sort: 70, enabled: false },
    { id: 126, parentId: 125, name: "通知列表", sort: 100, enabled: true },
    { id: 97, parentId: null, name: "账单查询", sort: 50, enabled: true },
    { id: 98, parentId: 97, name: "账单列表", sort: 100, enabled: true },
    { id: 152, parentId: null, name: "管理后台", sort: 20, enabled: true, locked: true },
    { id: 153, parentId: 152, name: "系统设置", sort: 100, enabled: true },
    { id: 251, parentId: null, name: "智企管理后台", sort: 18, enabled: true },
    { id: 252, parentId: 251, name: "智企管理端", sort: 50, enabled: true },
    { id: 271, parentId: 251, name: "平台管理", sort: 45, enabled: false },
    { id: 91, parentId: null, name: "产品管理", sort: 15, enabled: true },
    { id: 92, parentId: 91, name: "产品定义", sort: 100, enabled: true },
    { id: 93, parentId: 91, name: "产品计费策略", sort: 90, enabled: true },
    { id: 215, parentId: null, name: "经营分析", sort: 13, enabled: true },
    { id: 216, parentId: 215, name: "经营分析报表", sort: 100, enabled: true },
    { id: 119, parentId: null, name: "平台配置", sort: 10, enabled: true },
    { id: 120, parentId: 119, name: "企业配置列表", sort: 100, enabled: true },
    { id: 121, parentId: 119, name: "地域可用区", sort: 90, enabled: true },
    { id: 270, parentId: null, name: "操作审计", sort: 9, enabled: true },
    { id: 272, parentId: 270, name: "操作日志", sort: 100, enabled: true },
    { id: 263, parentId: null, name: "企业配置", sort: 8, enabled: false },
    { id: 264, parentId: 263, name: "企业列表", sort: 100, enabled: true },
];

const inputClass =
    "h-9 w-full rounded-md border bg-white px-3 text-sm text-gray-800 outline-none transition-colors placeholder:text-gray-400 focus:border-[#006bff] focus:ring-2 focus:ring-[#006bff]/10";

function PlusIcon({ className = "h-4 w-4" }: { className?: string }) {
    return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeWidth={2} d="M12 5v14M5 12h14" />
        </svg>
    );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
    return (
        <svg
            className={`h-2.5 w-2.5 transition-transform duration-150 ${expanded ? "rotate-90" : ""}`}
            fill="currentColor"
            viewBox="0 0 10 10"
            aria-hidden="true"
        >
            <path d="M2 1.5 8 5 2 8.5Z" />
        </svg>
    );
}

function EmptyIcon() {
    return (
        <svg className="h-10 w-10 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h10" />
        </svg>
    );
}

export default function MenuManagement() {
    const [menus, setMenus] = useState<MenuNode[]>(INITIAL_MENUS);
    const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set([251]));
    const [dialog, setDialog] = useState<MenuDialog | null>(null);
    const [fieldErrors, setFieldErrors] = useState<{ name?: string; sort?: string; parent?: string }>({});
    const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
    const nextIdRef = useRef(Math.max(...INITIAL_MENUS.map(item => item.id)) + 1);
    const nextToastIdRef = useRef(1);

    const dialogOpen = dialog !== null;

    useEffect(() => {
        if (!toast) return;
        const timer = window.setTimeout(() => setToast(null), 2200);
        return () => window.clearTimeout(timer);
    }, [toast]);

    useEffect(() => {
        if (!dialogOpen) return;
        const previousOverflow = document.body.style.overflow;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setDialog(null);
        };
        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [dialogOpen]);

    const showToast = (message: string) => {
        setToast({ id: nextToastIdRef.current++, message });
    };

    const rows = useMemo(() => {
        const validIds = new Set(menus.map(item => item.id));
        const childrenByParent = new Map<number | null, MenuNode[]>();
        const childrenByParentId = new Map<number, MenuNode[]>();

        menus.forEach(node => {
            const parentKey = node.parentId !== null && validIds.has(node.parentId) ? node.parentId : null;
            const siblings = childrenByParent.get(parentKey) ?? [];
            siblings.push(node);
            childrenByParent.set(parentKey, siblings);
            if (node.parentId !== null) {
                const children = childrenByParentId.get(node.parentId) ?? [];
                children.push(node);
                childrenByParentId.set(node.parentId, children);
            }
        });

        const compare = (a: MenuNode, b: MenuNode) => b.sort - a.sort || a.id - b.id;
        childrenByParent.forEach(children => children.sort(compare));
        childrenByParentId.forEach(children => children.sort(compare));

        const countDescendants = (nodeId: number): number =>
            (childrenByParentId.get(nodeId) ?? []).reduce(
                (count, child) => count + 1 + countDescendants(child.id),
                0,
            );

        const visibleRows: { node: MenuNode; depth: number; hasChildren: boolean; childCount: number }[] = [];
        const visited = new Set<number>();
        const visit = (parentId: number | null, depth: number) => {
            (childrenByParent.get(parentId) ?? []).forEach(node => {
                if (visited.has(node.id)) return;
                visited.add(node.id);
                const hasChildren = (childrenByParentId.get(node.id)?.length ?? 0) > 0;
                visibleRows.push({
                    node,
                    depth,
                    hasChildren,
                    childCount: countDescendants(node.id),
                });
                if (hasChildren && expandedIds.has(node.id)) visit(node.id, depth + 1);
            });
        };
        visit(null, 0);
        return visibleRows;
    }, [menus, expandedIds]);

    const toggleExpanded = (nodeId: number) => {
        setExpandedIds(previous => {
            const next = new Set(previous);
            if (next.has(nodeId)) next.delete(nodeId);
            else next.add(nodeId);
            return next;
        });
    };

    const openCreateDialog = (parentId: number | null) => {
        const siblingSorts = menus
            .filter(node => node.parentId === parentId)
            .map(node => node.sort);
        const defaultSort = siblingSorts.length > 0 ? Math.min(...siblingSorts) : 100;
        setFieldErrors({});
        setDialog({
            mode: "create",
            parentId,
            name: "",
            sort: String(defaultSort),
            enabled: true,
        });
    };

    const openEditDialog = (node: MenuNode) => {
        setFieldErrors({});
        setDialog({
            mode: "edit",
            nodeId: node.id,
            parentId: node.parentId,
            name: node.name,
            sort: String(node.sort),
            enabled: node.enabled,
        });
    };

    const validateDialog = (current: MenuDialog) => {
        const errors: { name?: string; sort?: string; parent?: string } = {};
        if (!current.name.trim()) {
            errors.name = current.parentId === null ? "请输入一级节点名称" : "请输入二级节点名称";
        }
        const sortText = current.sort.trim();
        if (!/^\d+$/.test(sortText) || !Number.isSafeInteger(Number(sortText))) {
            errors.sort = "排序值需为非负整数";
        }
        if (
            current.parentId !== null &&
            !menus.some(node => node.id === current.parentId && node.parentId === null)
        ) {
            errors.parent = "请选择上级节点";
        }
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const saveDialog = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!dialog || !validateDialog(dialog)) return;

        const name = dialog.name.trim();
        const sort = Number(dialog.sort.trim());

        if (dialog.mode === "edit" && dialog.nodeId !== undefined) {
            setMenus(previous =>
                previous.map(node =>
                    node.id === dialog.nodeId
                        ? { ...node, parentId: dialog.parentId, name, sort, enabled: dialog.enabled }
                        : node,
                ),
            );
            if (dialog.parentId !== null) {
                setExpandedIds(previous => new Set(previous).add(dialog.parentId!));
            }
            setDialog(null);
            showToast("菜单节点已更新");
            return;
        }

        const newId = nextIdRef.current++;
        setMenus(previous => [
            ...previous,
            {
                id: newId,
                parentId: dialog.parentId,
                name,
                sort,
                enabled: dialog.enabled,
            },
        ]);
        if (dialog.parentId !== null) {
            setExpandedIds(previous => new Set(previous).add(dialog.parentId!));
        }
        setDialog(null);
        showToast(dialog.parentId === null ? "一级节点已创建" : "二级节点已创建");
    };

    const toggleNodeEnabled = (node: MenuNode) => {
        const enabled = !node.enabled;
        setMenus(previous =>
            previous.map(item => (item.id === node.id ? { ...item, enabled } : item)),
        );
        showToast(`${enabled ? "已开启" : "已关闭"}「${node.name}」`);
    };

    const deleteNode = (node: MenuNode) => {
        const childCount = menus.reduce((count, item) => {
            let parentId = item.parentId;
            const visited = new Set<number>();
            while (parentId !== null && !visited.has(parentId)) {
                if (parentId === node.id) return count + 1;
                visited.add(parentId);
                parentId = menus.find(candidate => candidate.id === parentId)?.parentId ?? null;
            }
            return count;
        }, 0);
        const suffix = childCount > 0 ? `，其下 ${childCount} 个子节点也会一并删除` : "";
        if (!window.confirm(`确定删除「${node.name}」吗？${suffix}`)) return;

        const removedIds = new Set<number>([node.id]);
        let changed = true;
        while (changed) {
            changed = false;
            menus.forEach(item => {
                if (item.parentId !== null && removedIds.has(item.parentId) && !removedIds.has(item.id)) {
                    removedIds.add(item.id);
                    changed = true;
                }
            });
        }

        setMenus(previous => previous.filter(item => !removedIds.has(item.id)));
        setExpandedIds(previous => {
            const next = new Set(previous);
            removedIds.forEach(id => next.delete(id));
            return next;
        });
        setDialog(current => (current?.nodeId !== undefined && removedIds.has(current.nodeId) ? null : current));
        showToast("菜单节点已删除");
    };

    const dialogIsSecondLevel = Boolean(dialog && dialog.parentId !== null);
    const dialogLevelText = dialogIsSecondLevel ? "二级节点" : "一级节点";
    const dialogTitle =
        dialog?.mode === "edit"
            ? `修改${dialogLevelText}`
            : dialogIsSecondLevel
              ? "新建二级节点"
              : "新建一级节点";
    const parentOptions = menus
        .filter(node => node.parentId === null && (!node.locked || node.id === dialog?.parentId))
        .sort((a, b) => b.sort - a.sort || a.id - b.id);

    return (
        <div className="min-w-0 flex-1 overflow-auto bg-[#f5f6f8]">
            <div className="border-b border-gray-200 bg-white px-6 py-3.5">
                <h1 className="text-base font-medium text-gray-900">菜单管理</h1>
            </div>

            <div className="px-6 pb-8 pt-6">
                <section className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    <div className="flex justify-end px-4 pb-3 pt-4">
                        <button
                            type="button"
                            onClick={() => openCreateDialog(null)}
                            className="inline-flex h-[38px] shrink-0 items-center justify-center whitespace-nowrap rounded-md bg-[#006bff] px-4 text-sm font-medium text-white transition-colors hover:bg-[#005bd9] focus:outline-none focus:ring-2 focus:ring-[#006bff]/25"
                        >
                            新建一级节点
                        </button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[980px] table-fixed border-collapse text-left text-sm">
                            <thead>
                                <tr className="border-b border-gray-200">
                                    <th className="h-[46px] w-[120px] pl-8 pr-3 font-medium text-gray-700">ID</th>
                                    <th className="px-4 font-medium text-gray-700">节点名称</th>
                                    <th className="w-[104px] px-3 font-medium text-gray-700">排序值</th>
                                    <th className="w-[104px] px-3 font-medium text-gray-700">状态</th>
                                    <th className="w-[168px] px-3 font-medium text-gray-700">操作</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="h-64 px-5 text-center">
                                            <div className="flex flex-col items-center justify-center gap-3 text-gray-400">
                                                <EmptyIcon />
                                                <span className="text-sm">暂无菜单节点</span>
                                                <button
                                                    type="button"
                                                    onClick={() => openCreateDialog(null)}
                                                    className="text-sm font-medium text-[#006bff] hover:underline"
                                                >
                                                    新建一级节点
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    rows.map(({ node, depth, hasChildren }) => (
                                        <tr
                                            key={node.id}
                                            className={`h-[54px] border-b border-gray-200/70 text-gray-700 last:border-b-0 hover:bg-[#fafcff] ${
                                                hasChildren && expandedIds.has(node.id) ? "bg-[#f7f9fc]" : ""
                                            }`}
                                        >
                                            <td className="py-3 pl-2 pr-3">
                                                <div
                                                    className="flex items-center"
                                                    style={{ paddingLeft: depth * 40 }}
                                                >
                                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                                                        {hasChildren ? (
                                                            <button
                                                                type="button"
                                                                aria-label={`${expandedIds.has(node.id) ? "收起" : "展开"}${node.name}`}
                                                                aria-expanded={expandedIds.has(node.id)}
                                                                onClick={() => toggleExpanded(node.id)}
                                                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-300 hover:bg-gray-100 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-[#006bff]/20"
                                                            >
                                                                <ChevronIcon expanded={expandedIds.has(node.id)} />
                                                            </button>
                                                        ) : (
                                                            <span aria-hidden="true" />
                                                        )}
                                                    </span>
                                                    <span className="ml-1.5 tabular-nums text-gray-700">{node.id}</span>
                                                </div>
                                            </td>
                                            <td className="py-3 pr-5">
                                                <div
                                                    className="flex min-h-8 items-center"
                                                    style={{ paddingLeft: depth * 28 }}
                                                >
                                                    <span className="min-w-0 break-words text-gray-700">
                                                        {node.name}
                                                    </span>
                                                    {depth === 0 && !node.locked && (
                                                        <button
                                                            type="button"
                                                            aria-label={`为${node.name}添加子节点`}
                                                            title="添加子节点"
                                                            onClick={() => openCreateDialog(node.id)}
                                                            className="ml-2.5 flex h-8 w-8 shrink-0 items-center justify-center rounded border border-gray-300 bg-white text-gray-600 transition-colors hover:border-gray-400 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#006bff]/20"
                                                        >
                                                            <PlusIcon />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-3 py-3 tabular-nums text-gray-700">{node.sort}</td>
                                            <td className="px-3 py-3 whitespace-nowrap text-gray-700">
                                                {node.enabled ? "开启" : "关闭"}
                                            </td>
                                            <td className="px-3 py-3">
                                                {!node.locked && (
                                                    <div className="flex items-center gap-2.5 whitespace-nowrap">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditDialog(node)}
                                                            className="inline-flex h-[34px] min-w-[55px] items-center justify-center rounded border border-gray-300 bg-white px-3 text-sm text-gray-700 transition-colors hover:border-gray-400 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#006bff]/20"
                                                        >
                                                            修改
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleNodeEnabled(node)}
                                                            className="inline-flex h-[34px] min-w-[55px] items-center justify-center rounded border border-gray-300 bg-white px-3 text-sm text-gray-700 transition-colors hover:border-gray-400 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#006bff]/20"
                                                        >
                                                            {node.enabled ? "关闭" : "开启"}
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {dialog && (
                <div
                    className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4"
                    onMouseDown={event => {
                        if (event.target === event.currentTarget) setDialog(null);
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="menu-dialog-title"
                        className="w-full max-w-[520px] overflow-hidden rounded-lg bg-white shadow-2xl"
                    >
                        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
                            <h2 id="menu-dialog-title" className="text-base font-semibold text-gray-900">
                                {dialogTitle}
                            </h2>
                            <button
                                type="button"
                                aria-label="关闭弹窗"
                                onClick={() => setDialog(null)}
                                className="flex h-8 w-8 items-center justify-center rounded text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#006bff]/20"
                            >
                                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path strokeLinecap="round" strokeWidth={2} d="M6 6l12 12M18 6L6 18" />
                                </svg>
                            </button>
                        </div>

                        <form onSubmit={saveDialog} noValidate>
                            <div className="space-y-5 px-6 py-5">
                                {dialogIsSecondLevel && dialog && (
                                    <div>
                                        <label htmlFor="menu-node-parent" className="mb-2 block text-sm text-gray-700">
                                            <span className="mr-0.5 text-red-500">*</span>上级节点
                                        </label>
                                        <select
                                            id="menu-node-parent"
                                            value={dialog.parentId ?? ""}
                                            aria-invalid={!!fieldErrors.parent}
                                            aria-describedby={fieldErrors.parent ? "menu-node-parent-error" : undefined}
                                            onChange={event => {
                                                setDialog({ ...dialog, parentId: Number(event.target.value) });
                                                if (fieldErrors.parent) {
                                                    setFieldErrors({ ...fieldErrors, parent: undefined });
                                                }
                                            }}
                                            className={`${inputClass} border-gray-300`}
                                        >
                                            {parentOptions.map(node => (
                                                <option key={node.id} value={node.id}>
                                                    {node.name}（ID：{node.id}）
                                                </option>
                                            ))}
                                        </select>
                                        {fieldErrors.parent && (
                                            <p id="menu-node-parent-error" className="mt-1.5 text-xs text-red-500">
                                                {fieldErrors.parent}
                                            </p>
                                        )}
                                    </div>
                                )}

                                <div>
                                    <label htmlFor="menu-node-name" className="mb-2 block text-sm text-gray-700">
                                        <span className="mr-0.5 text-red-500">*</span>{dialogLevelText}名称
                                    </label>
                                    <input
                                        id="menu-node-name"
                                        autoFocus
                                        value={dialog.name}
                                        maxLength={50}
                                        placeholder={`请输入${dialogLevelText}名称`}
                                        aria-invalid={!!fieldErrors.name}
                                        aria-describedby={fieldErrors.name ? "menu-node-name-error" : undefined}
                                        onChange={event => {
                                            setDialog({ ...dialog, name: event.target.value });
                                            if (fieldErrors.name) setFieldErrors({ ...fieldErrors, name: undefined });
                                        }}
                                        className={`${inputClass} ${
                                            fieldErrors.name ? "border-red-400" : "border-gray-300"
                                        }`}
                                    />
                                    {fieldErrors.name && (
                                        <p id="menu-node-name-error" className="mt-1.5 text-xs text-red-500">
                                            {fieldErrors.name}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label htmlFor="menu-node-sort" className="mb-2 block text-sm text-gray-700">
                                        <span className="mr-0.5 text-red-500">*</span>排序值
                                    </label>
                                    <input
                                        id="menu-node-sort"
                                        type="number"
                                        min="0"
                                        step="1"
                                        inputMode="numeric"
                                        value={dialog.sort}
                                        placeholder="请输入排序值"
                                        aria-invalid={!!fieldErrors.sort}
                                        aria-describedby={fieldErrors.sort ? "menu-node-sort-error" : undefined}
                                        onChange={event => {
                                            setDialog({ ...dialog, sort: event.target.value });
                                            if (fieldErrors.sort) setFieldErrors({ ...fieldErrors, sort: undefined });
                                        }}
                                        className={`${inputClass} ${
                                            fieldErrors.sort ? "border-red-400" : "border-gray-300"
                                        }`}
                                    />
                                    {fieldErrors.sort && (
                                        <p id="menu-node-sort-error" className="mt-1.5 text-xs text-red-500">
                                            {fieldErrors.sort}
                                        </p>
                                    )}
                                </div>

                                <fieldset>
                                    <legend className="mb-2 block text-sm text-gray-700">状态</legend>
                                    <div
                                        role="radiogroup"
                                        aria-label="状态"
                                        className="inline-flex rounded-md border border-gray-300 bg-gray-50 p-0.5"
                                    >
                                        {[
                                            { value: true, label: "开启" },
                                            { value: false, label: "关闭" },
                                        ].map(option => {
                                            const active = dialog.enabled === option.value;
                                            return (
                                                <button
                                                    key={option.label}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={active}
                                                    onClick={() => setDialog({ ...dialog, enabled: option.value })}
                                                    className={`h-8 min-w-[68px] rounded px-3 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[#006bff]/20 ${
                                                        active
                                                            ? "bg-white font-medium text-[#006bff] shadow-sm"
                                                            : "text-gray-600 hover:text-gray-900"
                                                    }`}
                                                >
                                                    {option.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </fieldset>
                            </div>

                            <div className="flex items-center justify-between gap-3 border-t border-gray-200 bg-gray-50 px-6 py-4">
                                <div>
                                    {dialog.mode === "edit" && dialog.nodeId !== undefined && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const node = menus.find(item => item.id === dialog.nodeId);
                                                if (node) deleteNode(node);
                                            }}
                                            className="text-sm text-red-500 transition-colors hover:text-red-600 focus:outline-none focus:underline"
                                        >
                                            删除节点
                                        </button>
                                    )}
                                </div>
                                <div className="flex justify-end gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setDialog(null)}
                                        className="inline-flex h-9 min-w-[72px] items-center justify-center rounded-md border border-gray-300 bg-white px-4 text-sm text-gray-700 transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-200"
                                    >
                                        取消
                                    </button>
                                    <button
                                        type="submit"
                                        className="inline-flex h-9 min-w-[72px] items-center justify-center rounded-md bg-[#006bff] px-4 text-sm font-medium text-white transition-colors hover:bg-[#005bd9] focus:outline-none focus:ring-2 focus:ring-[#006bff]/25"
                                    >
                                        保存
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {toast && (
                <div
                    key={toast.id}
                    role="status"
                    aria-live="polite"
                    className="fixed left-1/2 top-5 z-[130] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-md border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-700 shadow-lg"
                >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                        <svg className="h-2.5 w-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                    </span>
                    {toast.message}
                </div>
            )}
        </div>
    );
}
