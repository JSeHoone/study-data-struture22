import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

/**
 * Graph + BFS/DFS Web-PPT (React single-file)
 * - Slide-style navigation
 * - Visualizer: click a node to choose start
 * - Compare mode: BFS vs DFS side-by-side
 * - Code viewer: show BFS/DFS code (educational)
 * - Speed control + step log
 *
 * Tip: Drop into a Vite React project as App.jsx
 */

// ---------- Sample graph (edit freely) ----------
const NODES = [
    { id: 1, x: 90, y: 190 },
    { id: 2, x: 210, y: 90 },
    { id: 3, x: 210, y: 290 },
    { id: 4, x: 350, y: 190 },
    { id: 5, x: 500, y: 110 },
    { id: 6, x: 500, y: 270 },
];

const EDGES = [
    [1, 2],
    [1, 3],
    [2, 4],
    [3, 4],
    [4, 5],
    [4, 6],
    [2, 5],
];

// adjacency list (undirected for this demo)
const buildAdj = (nodes, edges) => {
    const adj = Object.fromEntries(nodes.map((n) => [n.id, []]));
    edges.forEach(([a, b]) => {
        adj[a].push(b);
        adj[b].push(a);
    });
    // stable ordering helps deterministic traversal
    Object.keys(adj).forEach((k) => adj[k].sort((x, y) => x - y));
    return adj;
};

const CODE_BFS = `// BFS (Queue)
// Java implementation

public static void bfs(int start, Map<Integer, List<Integer>> adj) {
    Set<Integer> visited = new HashSet<>();
    Queue<Integer> queue = new ArrayDeque<>();

    queue.offer(start);

    while (!queue.isEmpty()) {
        int cur = queue.poll();
        if (visited.contains(cur)) continue;

        visited.add(cur);
        // visit(cur)

        for (int next : adj.get(cur)) {
            if (!visited.contains(next)) {
                queue.offer(next);
            }
        }
    }
}`;

const CODE_DFS = `// DFS (Recursion)
// Java implementation

public static void dfs(int cur, Map<Integer, List<Integer>> adj, Set<Integer> visited) {
    if (visited.contains(cur)) return;

    visited.add(cur);
    // visit(cur)

    for (int next : adj.get(cur)) {
        dfs(next, adj, visited);
    }
}`;

// ---------- Helpers ----------
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Build BFS steps for animation.
 * Each step can include: visit node, enqueue, dequeue, edge highlight.
 */
function buildBfsSteps(adj, start) {
    const visited = new Set();
    const q = [start];
    const steps = [];

    steps.push({ type: "init", start, queue: [start], visited: [] });

    while (q.length) {
        const cur = q.shift();
        steps.push({ type: "dequeue", node: cur, queue: [...q], visited: [...visited] });

        if (visited.has(cur)) {
            steps.push({ type: "skip", node: cur, queue: [...q], visited: [...visited] });
            continue;
        }

        visited.add(cur);
        steps.push({ type: "visit", node: cur, queue: [...q], visited: [...visited] });

        for (const nxt of adj[cur]) {
            steps.push({ type: "consider", from: cur, to: nxt, queue: [...q], visited: [...visited] });
            if (!visited.has(nxt)) {
                q.push(nxt);
                steps.push({ type: "enqueue", node: nxt, queue: [...q], visited: [...visited], from: cur });
            }
        }
    }

    steps.push({ type: "done", queue: [], visited: [...visited] });
    return steps;
}

/**
 * Build DFS steps for animation.
 * We record enter/visit, consider edge, backtrack.
 */
function buildDfsSteps(adj, start) {
    const visited = new Set();
    const steps = [];

    function rec(cur) {
        steps.push({ type: "enter", node: cur, stackHint: "call", visited: [...visited] });

        if (visited.has(cur)) {
            steps.push({ type: "skip", node: cur, visited: [...visited] });
            steps.push({ type: "backtrack", node: cur, stackHint: "return", visited: [...visited] });
            return;
        }

        visited.add(cur);
        steps.push({ type: "visit", node: cur, visited: [...visited] });

        for (const nxt of adj[cur]) {
            steps.push({ type: "consider", from: cur, to: nxt, visited: [...visited] });
            rec(nxt);
        }

        steps.push({ type: "backtrack", node: cur, stackHint: "return", visited: [...visited] });
    }

    steps.push({ type: "init", start, visited: [] });
    rec(start);
    steps.push({ type: "done", visited: [...visited] });

    return steps;
}

// ---------- UI Components ----------
function Pill({ children }) {
    return (
        <span className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/80">
      {children}
    </span>
    );
}

function PrimaryButton({ children, onClick, disabled }) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className={`rounded-2xl px-4 py-2 text-sm shadow-sm transition active:scale-[0.99] ${
                disabled
                    ? "bg-white/10 text-white/40"
                    : "bg-white text-black hover:bg-white/90"
            }`}
        >
            {children}
        </button>
    );
}

function GhostButton({ children, onClick, disabled }) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className={`rounded-2xl px-4 py-2 text-sm transition ${
                disabled
                    ? "bg-transparent text-white/30"
                    : "bg-white/5 text-white hover:bg-white/10"
            }`}
        >
            {children}
        </button>
    );
}

function CodeViewer({ title, code, open, onToggle }) {
    return (
        <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3">
                <div className="text-sm font-medium text-white/90">{title}</div>
                <GhostButton onClick={onToggle}>{open ? "코드 숨기기" : "코드 보기"}</GhostButton>
            </div>
            <AnimatePresence initial={false}>
                {open && (
                    <motion.pre
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="m-0 overflow-auto border-t border-white/10 bg-black/40 p-4 text-xs leading-5 text-white/80"
                    >
                        <code>{code}</code>
                    </motion.pre>
                )}
            </AnimatePresence>
        </div>
    );
}

function GraphSvg({
                      nodes,
                      edges,
                      visitedSet,
                      activeEdge,
                      startNode,
                      onNodeClick,
                      title,
                  }) {
    const nodeById = useMemo(() => {
        const m = new Map();
        nodes.forEach((n) => m.set(n.id, n));
        return m;
    }, [nodes]);

    return (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
                <div className="text-sm font-medium text-white/90">{title}</div>
                <div className="flex gap-2">
                    <Pill>시작 노드: {startNode}</Pill>
                    <Pill>방문: {visitedSet.size}</Pill>
                </div>
            </div>

            <svg
                viewBox="0 0 600 380"
                className="h-[320px] w-full rounded-xl bg-black/30"
            >
                {/* edges */}
                {edges.map(([a, b], idx) => {
                    const A = nodeById.get(a);
                    const B = nodeById.get(b);
                    const isActive =
                        activeEdge &&
                        ((activeEdge.from === a && activeEdge.to === b) ||
                            (activeEdge.from === b && activeEdge.to === a));

                    return (
                        <line
                            key={idx}
                            x1={A.x}
                            y1={A.y}
                            x2={B.x}
                            y2={B.y}
                            strokeWidth={isActive ? 5 : 3}
                            stroke={isActive ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.25)"}
                            strokeLinecap="round"
                        />
                    );
                })}

                {/* nodes */}
                {nodes.map((n) => {
                    const isStart = n.id === startNode;
                    const isVisited = visitedSet.has(n.id);

                    const fill = isStart
                        ? "rgba(255,255,255,0.95)"
                        : isVisited
                            ? "rgba(255,255,255,0.55)"
                            : "rgba(255,255,255,0.18)";

                    const stroke = isStart
                        ? "rgba(0,0,0,0.8)"
                        : "rgba(255,255,255,0.25)";

                    return (
                        <g key={n.id} onClick={() => onNodeClick?.(n.id)} className="cursor-pointer">
                            <circle cx={n.x} cy={n.y} r={22} fill={fill} stroke={stroke} strokeWidth={2} />
                            <text
                                x={n.x}
                                y={n.y + 5}
                                textAnchor="middle"
                                fontSize={14}
                                fill={isStart ? "rgba(0,0,0,0.9)" : "rgba(255,255,255,0.9)"}
                                style={{ userSelect: "none" }}
                            >
                                {n.id}
                            </text>
                        </g>
                    );
                })}
            </svg>

            <div className="mt-2 text-xs text-white/60">
                노드를 클릭해서 시작점을 바꿀 수 있어요.
            </div>
        </div>
    );
}

function StepLog({ steps, activeIndex }) {
    const visible = useMemo(() => {
        const start = Math.max(0, activeIndex - 4);
        const end = Math.min(steps.length, activeIndex + 3);
        return steps.slice(start, end).map((s, i) => ({ s, idx: start + i }));
    }, [steps, activeIndex]);

    const label = (st) => {
        switch (st.type) {
            case "init":
                return `init: start=${st.start}`;
            case "dequeue":
                return `dequeue: ${st.node}`;
            case "enqueue":
                return `enqueue: ${st.node}`;
            case "enter":
                return `enter: ${st.node}`;
            case "visit":
                return `visit: ${st.node}`;
            case "consider":
                return `consider edge: ${st.from} → ${st.to}`;
            case "backtrack":
                return `backtrack: ${st.node}`;
            case "skip":
                return `skip visited: ${st.node}`;
            case "done":
                return `done`;
            default:
                return st.type;
        }
    };

    return (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="mb-2 flex items-center justify-between">
                <div className="text-sm font-medium text-white/90">탐색 로그</div>
                <Pill>
                    step {steps.length ? activeIndex + 1 : 0}/{steps.length}
                </Pill>
            </div>

            <div className="space-y-2">
                {visible.length === 0 ? (
                    <div className="text-xs text-white/60">아직 실행 전이에요.</div>
                ) : (
                    visible.map(({ s, idx }) => (
                        <div
                            key={idx}
                            className={`rounded-xl px-3 py-2 text-xs ${
                                idx === activeIndex
                                    ? "bg-white text-black"
                                    : "bg-black/30 text-white/75"
                            }`}
                        >
                            {label(s)}
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

function VisualizerPanel({ mode, adj, nodes, edges }) {
    const [startNode, setStartNode] = useState(nodes[0]?.id ?? 1);
    const [speed, setSpeed] = useState(650);
    const [running, setRunning] = useState(false);
    const [codeOpen, setCodeOpen] = useState(false);

    const [steps, setSteps] = useState([]);
    const [stepIndex, setStepIndex] = useState(-1);

    const visitedSet = useMemo(() => {
        if (stepIndex < 0 || stepIndex >= steps.length) return new Set();
        const st = steps[stepIndex];
        return new Set(st.visited ?? []);
    }, [steps, stepIndex]);

    const activeEdge = useMemo(() => {
        if (stepIndex < 0 || stepIndex >= steps.length) return null;
        const st = steps[stepIndex];
        if (st.type === "consider") return { from: st.from, to: st.to };
        if (st.type === "enqueue" && st.from != null) return { from: st.from, to: st.node };
        return null;
    }, [steps, stepIndex]);

    const code = mode === "BFS" ? CODE_BFS : CODE_DFS;

    // rebuild steps whenever start changes (if not running)
    useEffect(() => {
        if (running) return;
        setSteps([]);
        setStepIndex(-1);
    }, [startNode, running]);

    const buildSteps = () => {
        return mode === "BFS" ? buildBfsSteps(adj, startNode) : buildDfsSteps(adj, startNode);
    };

    const reset = () => {
        setRunning(false);
        setSteps([]);
        setStepIndex(-1);
    };

    const run = async () => {
        if (running) return;
        const built = buildSteps();
        setSteps(built);
        setRunning(true);

        for (let i = 0; i < built.length; i++) {
            setStepIndex(i);
            // eslint-disable-next-line no-await-in-loop
            await sleep(speed);
        }

        setRunning(false);
    };

    const stepOnce = () => {
        if (running) return;
        if (steps.length === 0) {
            const built = buildSteps();
            setSteps(built);
            setStepIndex(0);
            return;
        }
        setStepIndex((i) => clamp(i + 1, 0, steps.length - 1));
    };

    const stepBack = () => {
        if (running) return;
        if (steps.length === 0) return;
        setStepIndex((i) => clamp(i - 1, 0, steps.length - 1));
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <Pill>{mode}</Pill>
                    <Pill>속도: {speed}ms</Pill>
                </div>

                <div className="flex flex-wrap gap-2">
                    <PrimaryButton onClick={run} disabled={running}>
                        실행
                    </PrimaryButton>
                    <GhostButton onClick={stepBack} disabled={running || steps.length === 0}>
                        ◀ 한 단계
                    </GhostButton>
                    <GhostButton onClick={stepOnce} disabled={running}>
                        한 단계 ▶
                    </GhostButton>
                    <GhostButton onClick={reset} disabled={running && steps.length > 0}>
                        리셋
                    </GhostButton>
                </div>
            </div>

            <div className="flex items-center gap-3">
                <div className="text-xs text-white/60">빠르게</div>
                <input
                    type="range"
                    min={150}
                    max={1200}
                    value={speed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                    className="w-full"
                    disabled={running}
                />
                <div className="text-xs text-white/60">느리게</div>
            </div>

            <GraphSvg
                nodes={nodes}
                edges={edges}
                visitedSet={visitedSet}
                activeEdge={activeEdge}
                startNode={startNode}
                onNodeClick={(id) => {
                    if (running) return;
                    setStartNode(id);
                }}
                title={`${mode} 시뮬레이터`}
            />

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <StepLog steps={steps} activeIndex={stepIndex} />
                <CodeViewer
                    title={`${mode} 코드`}
                    code={code}
                    open={codeOpen}
                    onToggle={() => setCodeOpen((v) => !v)}
                />
            </div>

            <div className="text-xs text-white/55">
                팁) 실행 중에는 시작 노드를 바꿀 수 없도록 막아두었어요.
            </div>
        </div>
    );
}

function SlideShell({ title, subtitle, children }) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="mx-auto w-full max-w-6xl"
        >
            <div className="mb-6">
                <div className="text-3xl font-semibold text-white">{title}</div>
                {subtitle && <div className="mt-2 text-sm text-white/65">{subtitle}</div>}
            </div>
            {children}
        </motion.div>
    );
}

export default function App() {
    const adj = useMemo(() => buildAdj(NODES, EDGES), []);
    // 첫 슬라이드(예시 그래프)에서 노드 클릭으로 시작점을 바꿀 수 있도록 상태를 둡니다.
    const [introStartNode, setIntroStartNode] = useState(NODES[0]?.id ?? 1);
    const [slide, setSlide] = useState(0);

    const slides = useMemo(
        () => [
            {
                key: "graph",
                title: "Graph Theory",
                subtitle: "그래프의 기본 개념: Vertex(노드) / Edge(간선)",
                body: (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                            <div className="text-base font-medium text-white/90">그래프란?</div>
                            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-white/70">
                                <li>노드(정점)와 간선(연결)로 표현하는 자료구조</li>
                                <li>관계(연결성)를 모델링하기 좋음</li>
                                <li>대표 예: 지도/길찾기, 친구 관계, 추천 시스템</li>
                            </ul>
                            <div className="mt-4 flex flex-wrap gap-2">
                                <Pill>무방향</Pill>
                                <Pill>방향</Pill>
                                <Pill>가중치</Pill>
                            </div>
                        </div>

                        <GraphSvg
                            nodes={NODES}
                            edges={EDGES}
                            visitedSet={new Set()}
                            activeEdge={null}
                            startNode={introStartNode}
                            onNodeClick={(id) => setIntroStartNode(id)}
                            title="예시 그래프"
                        />
                    </div>
                ),
            },
            {
                key: "bfs",
                title: "BFS (Breadth-First Search)",
                subtitle: "가까운 노드부터 넓게 탐색 (Queue)",
                body: (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                            <div className="text-base font-medium text-white/90">핵심 아이디어</div>
                            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-white/70">
                                <li>Queue(선입선출)로 다음 방문 후보를 관리</li>
                                <li>거리(레벨) 순으로 방문 → 최단 경로에 자주 사용</li>
                                <li>방문 체크(visited)가 중요</li>
                            </ul>
                            <div className="mt-4 rounded-xl bg-black/30 p-3 text-xs text-white/70">
                                예) 1에서 시작하면: 1 → (2,3) → 4 → (5,6) ...
                            </div>
                        </div>
                        <CodeViewer title="BFS 코드" code={CODE_BFS} open={true} onToggle={() => {}} />
                    </div>
                ),
            },
            {
                key: "dfs",
                title: "DFS (Depth-First Search)",
                subtitle: "가능한 깊게 들어가며 탐색 (Stack / Recursion)",
                body: (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                            <div className="text-base font-medium text-white/90">핵심 아이디어</div>
                            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-white/70">
                                <li>Stack(후입선출) 또는 재귀 호출로 깊게 탐색</li>
                                <li>막히면 되돌아오는(backtrack) 흐름</li>
                                <li>경로 탐색, 조합/백트래킹 문제에 자주 사용</li>
                            </ul>
                            <div className="mt-4 rounded-xl bg-black/30 p-3 text-xs text-white/70">
                                예) 1에서 시작하면: 1 → 2 → 4 → 5 ... 이후 돌아와서 다른 분기
                            </div>
                        </div>
                        <CodeViewer title="DFS 코드" code={CODE_DFS} open={true} onToggle={() => {}} />
                    </div>
                ),
            },
            {
                key: "viz",
                title: "BFS vs DFS 비교 모드",
                subtitle: "같은 시작 노드여도, 방문 순서/흐름이 다르게 보이는 걸 직접 확인",
                body: (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <VisualizerPanel mode="BFS" adj={adj} nodes={NODES} edges={EDGES} />
                        <VisualizerPanel mode="DFS" adj={adj} nodes={NODES} edges={EDGES} />
                    </div>
                ),
            },
        ],
        [adj, introStartNode]
    );

    const go = (delta) => setSlide((s) => clamp(s + delta, 0, slides.length - 1));

    // keyboard navigation: ←/→
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "ArrowRight") go(1);
            if (e.key === "ArrowLeft") go(-1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const cur = slides[slide];

    return (
        <div className="min-h-screen bg-[#0b0c10] text-white">
            <div className="mx-auto max-w-6xl px-4 py-8">
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <div className="rounded-2xl bg-white/10 px-3 py-2 text-sm font-medium">
                            Graph · BFS · DFS
                        </div>
                        <Pill>
                            슬라이드 {slide + 1}/{slides.length}
                        </Pill>
                    </div>

                    <div className="flex gap-2">
                        <GhostButton onClick={() => go(-1)} disabled={slide === 0}>
                            ◀ 이전
                        </GhostButton>
                        <PrimaryButton onClick={() => go(1)} disabled={slide === slides.length - 1}>
                            다음 ▶
                        </PrimaryButton>
                    </div>
                </div>

                <AnimatePresence mode="wait">
                    <SlideShell key={cur.key} title={cur.title} subtitle={cur.subtitle}>
                        {cur.body}
                    </SlideShell>
                </AnimatePresence>

                <div className="mt-8 text-xs text-white/45">
                    단축키: ←/→ 로 슬라이드 이동
                </div>
            </div>
        </div>
    );
}
