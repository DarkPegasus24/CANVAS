import { useState, useEffect, useRef } from "react";
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";
const API = `${API_BASE}/api/inspos`;

// Category configurations matching Analog Zine tabs
const CATEGORIES_CONFIG = {
  all: { label: "> all_scraps", key: "all", clip: "all" },
  coding: { label: "> code_snippets", key: "coding", clip: "code", fallback: "vintage mechanical keyboard terminal code" },
  "3d": { label: "> print_files", key: "3d", clip: "3dprinting", fallback: "3d printed geometric vase dark charcoal filament" },
  resin: { label: "> art_refs", key: "resin", clip: "art_ref", fallback: "deep space dark resin art pour canvas" },
  bike: { label: "> bikes", key: "bike", clip: "bikes", fallback: "enduro mountain bike rocky pine forest trail" },
  shopping: { label: "> wishlist", key: "shopping", clip: "wishlist", fallback: "audiophile planar magnetic headphones slate table" },
  general: { label: "> general", key: "general", clip: "memo", fallback: "analog polaroid typewriter notebook journal" },
};

function getCategoryConfig(cat) {
  const key = (cat || "").toLowerCase().trim();
  return (
    CATEGORIES_CONFIG[key] || {
      label: `> ${key.replace(/\s+/g, "_")}`,
      key: key,
      clip: key,
      fallback: "analog polaroid typewriter scrapbook art",
    }
  );
}

// AI classification via backend API so we do not expose private keys in the browser.
async function suggestCategory(title) {
  if (!title || !title.trim()) return "general";
  try {
    const res = await fetch(`${API_BASE}/api/ai/classify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: title }),
    });

    if (!res.ok) return "general";
    const data = await res.json();
    return data.category || "general";
  } catch (err) {
    console.error("Groq classification error:", err);
    return "general";
  }
}

// Image previews also resolve through backend to keep API keys server-side.
async function fetchImage(title, category) {
  try {
    const params = new URLSearchParams({
      title: title || "",
      category: category || "",
    });
    const res = await fetch(`${API_BASE}/api/ai/image?${params.toString()}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.imageUrl || null;
  } catch {
    return null;
  }
}

const cardRotations = [-2, 3, -1, 2, -3, 1, -2, 2.5];
const parallaxSpeeds = [0.02, 0.04, -0.03, 0.01, 0.05, -0.02, 0.03, -0.04];
const heights = [240, 280, 200, 310, 250, 220, 290, 230];

export default function App() {
  const [inspos, setInspos] = useState([]);
  const [cardImages, setCardImages] = useState({});
  const [form, setForm] = useState({ title: "", link: "", category: "coding", notes: "" });
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [darkMode, setDarkMode] = useState(true);
  const [pinnedIds, setPinnedIds] = useState(new Set());
  const [copiedId, setCopiedId] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const containerRef = useRef(null);

  const loadInspos = () => {
    axios
      .get(API)
      .then((res) => {
        if (Array.isArray(res.data)) {
          setInspos(res.data);
        }
      })
      .catch((err) => console.warn("Spring Boot backend connecting...", err.message));
  };

  useEffect(() => {
    loadInspos();
  }, []);

  useEffect(() => {
    inspos.forEach((inspo) => {
      if (inspo.id && !cardImages[inspo.id] && inspo.title) {
        fetchImage(inspo.title, inspo.category).then((url) => {
          if (url) {
            setCardImages((prev) => ({ ...prev, [inspo.id]: url }));
          }
        });
      }
    });
  }, [inspos]);

  // Mousemove subtle parallax effect for analog zine feel
  useEffect(() => {
    const container = containerRef.current;
    if (!container || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const handleMouseMove = (e) => {
      const x = (e.clientX - window.innerWidth / 2) / 100;
      const y = (e.clientY - window.innerHeight / 2) / 100;
      const layers = container.querySelectorAll(".parallax-layer");

      layers.forEach((layer) => {
        const speed = parseFloat(layer.getAttribute("data-speed") || "0.02");
        const xOffset = x * speed * 100;
        const yOffset = y * speed * 100;
        layer.style.transform = `translate(${xOffset}px, ${yOffset}px)`;
      });
    };

    const handleMouseLeave = () => {
      const layers = container.querySelectorAll(".parallax-layer");
      layers.forEach((layer) => {
        layer.style.transform = "";
      });
    };

    container.addEventListener("mousemove", handleMouseMove);
    container.addEventListener("mouseleave", handleMouseLeave);
    return () => {
      container.removeEventListener("mousemove", handleMouseMove);
      container.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [inspos, activeTab]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      title: "",
      link: "",
      category: activeTab !== "all" ? activeTab : "coding",
      notes: "",
    });
    setOpen(true);
  };

  const openEdit = (inspo) => {
    setEditingId(inspo.id);
    setForm({
      title: inspo.title || "",
      link: inspo.link || "",
      category: inspo.category || "general",
      notes: inspo.notes || "",
    });
    setOpen(true);
  };

  const handleAiAutoTag = async () => {
    if (!form.title && !form.notes) return;
    setAiLoading(true);
    const suggested = await suggestCategory(form.title || form.notes);
    setForm((prev) => ({ ...prev, category: suggested }));
    setAiLoading(false);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);

    try {
      if (editingId) {
        const res = await axios.put(`${API}/${editingId}`, form);
        setInspos(inspos.map((i) => (i.id === editingId ? res.data : i)));
      } else {
        const res = await axios.post(API, form);
        setInspos([res.data, ...inspos]);
      }
      setOpen(false);
      setForm({ title: "", link: "", category: "coding", notes: "" });
      setEditingId(null);
    } catch (err) {
      console.error("Save error:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await axios.delete(`${API}/${id}`);
      setInspos(inspos.filter((i) => i.id !== id));
      setDeleteConfirm(null);
    } catch (err) {
      console.error("Delete error:", err);
    }
  };

  const togglePin = (id) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyLink = (link, id) => {
    if (!link) return;
    navigator.clipboard.writeText(link);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  // Set CSS variables for complete Theme parity
  const themeVars = darkMode
    ? {
        "--color-bg": "#1a1a1a",
        "--color-surface": "#2a2a2a",
        "--color-surface-variant": "#222222",
        "--color-on-surface": "#e5e5e5",
        "--color-on-surface-variant": "#a3a3a3",
        "--color-primary": "#6366f1",
        "--color-primary-container": "#312e81",
        "--color-outline": "#404040",
        "--color-outline-variant": "#525252",
        "--color-error": "#ef4444",
        "--tape-bg": "rgba(255, 255, 255, 0.15)",
        "--memo-card-bg": "#2d2d2d",
        "--stack-card-bg": "#242424",
        "--noise-op": "0.04",
      }
    : {
        "--color-bg": "#f4f0e6",
        "--color-surface": "#ffffff",
        "--color-surface-variant": "#e9e5db",
        "--color-on-surface": "#2c2c2c",
        "--color-on-surface-variant": "#4a4a4a",
        "--color-primary": "#c85a32",
        "--color-primary-container": "#f1dac4",
        "--color-outline": "#b8b2a7",
        "--color-outline-variant": "#d4cebf",
        "--color-error": "#b33939",
        "--tape-bg": "rgba(240, 235, 220, 0.7)",
        "--memo-card-bg": "#fffaeb",
        "--stack-card-bg": "#f0ead6",
        "--noise-op": "0.08",
      };

  // Build dynamic tabs list including standard tabs + any custom categories present in data
  const defaultKeys = ["coding", "3d", "resin", "bike", "shopping", "general"];
  const dynamicCategories = Array.from(
    new Set(
      inspos
        .map((i) => (i.category || "general").toLowerCase().trim())
        .filter((c) => c && !defaultKeys.includes(c))
    )
  );

  const allTabs = [
    ...defaultKeys.map((k) => ({ key: k, label: CATEGORIES_CONFIG[k]?.label || `> ${k}` })),
    ...dynamicCategories.map((k) => ({ key: k, label: `> ${k.replace(/\s+/g, "_")}` })),
    { key: "all", label: "> all_scraps" },
  ];

  const filtered = inspos
    .filter((i) => activeTab === "all" || (i.category || "general").toLowerCase() === activeTab)
    .filter(
      (i) =>
        !search ||
        i.title?.toLowerCase().includes(search.toLowerCase()) ||
        i.notes?.toLowerCase().includes(search.toLowerCase()) ||
        i.link?.toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => (pinnedIds.has(b.id) ? 1 : 0) - (pinnedIds.has(a.id) ? 1 : 0));

  return (
    <div
      style={themeVars}
      className="text-on-surface font-typewriter antialiased min-h-screen bg-background relative selection:bg-primary selection:text-white flex flex-col no-scrollbar"
    >
      <style>{`
        /* Global Scrollbar Removal for Clean Analog Aesthetic */
        *::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        * {
          -ms-overflow-style: none !important;
          scrollbar-width: none !important;
        }

        body { 
          background-color: var(--color-bg);
          background-image: url("data:image/svg+xml,%3Csvg width='100' height='100' viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100' height='100' filter='url(%23noise)' opacity='var(--noise-op)' fill='%23ffffff'/%3E%3C/svg%3E");
          transition: background-color 0.3s ease, color 0.3s ease;
          overflow-x: hidden;
        }
        
        /* Messy masonry */
        .masonry-grid {
          column-gap: 2rem;
          padding: 1rem 0 3rem;
        }
        .masonry-item {
          break-inside: avoid;
          display: inline-block;
          width: 100%;
          margin-bottom: 3rem;
          position: relative;
        }
        
        /* Masking tape effect */
        .tape {
          position: absolute;
          top: -15px;
          left: 50%;
          transform: translateX(-50%) rotate(-2deg);
          width: 80px;
          height: 25px;
          background-color: var(--tape-bg);
          backdrop-filter: blur(2px);
          box-shadow: 0 1px 3px rgba(0,0,0,0.25);
          z-index: 10;
          transition: transform 0.3s ease, border-radius 0.3s ease;
        }
        .tape:after, .tape:before {
          content: '';
          position: absolute;
          top: 0;
          width: 10px;
          height: 100%;
          background-color: inherit;
        }
        .tape:before {
          left: -5px;
          border-left: 1px dashed rgba(255,255,255,0.2);
        }
        .tape:after {
          right: -5px;
          border-right: 1px dashed rgba(255,255,255,0.2);
        }

        .masonry-item:hover .tape {
          transform: translateX(-50%) rotate(-5deg) translateY(-2px);
          border-radius: 2px 2px 0 0;
        }
        
        .polaroid, .memo-card, .stack-card {
          background: var(--color-surface);
          box-shadow: 2px 4px 15px rgba(0,0,0,0.35);
          transition: transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275), box-shadow 0.4s ease;
          will-change: transform;
        }
        .polaroid {
          padding: 12px 12px 40px 12px;
        }
        .memo-card {
          background: var(--memo-card-bg);
        }
        .stack-card {
          background: var(--stack-card-bg);
        }
        
        .masonry-item:hover .polaroid,
        .masonry-item:hover .memo-card,
        .masonry-item:hover .stack-card {
          transform: scale(1.04) rotate(0deg) !important;
          box-shadow: 0 20px 25px -5px rgba(0,0,0,0.4), 0 10px 10px -5px rgba(0,0,0,0.2), 2px 2px 10px rgba(0,0,0,0.2) inset;
          z-index: 20;
        }

        .nav-link {
          position: relative;
        }
        .nav-link::after {
          content: '';
          position: absolute;
          width: 100%;
          transform: scaleX(0);
          height: 2px;
          bottom: -2px;
          left: 0;
          background-color: var(--color-primary);
          transform-origin: bottom right;
          transition: transform 0.25s ease-out;
        }
        .nav-link:hover::after {
          transform: scaleX(1);
          transform-origin: bottom left;
        }

        .material-symbols-outlined {
          font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24;
          vertical-align: middle;
        }
        
        @media (prefers-reduced-motion: reduce) {
          * {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
          }
        }
      `}</style>

      {/* TopNavBar (Fixed / Sticky Header) */}
      <nav className="flex justify-between items-center w-full px-6 h-20 sticky top-0 z-50 bg-background/95 backdrop-blur-md border-b-2 border-outline border-dashed">
        <div className="flex items-center gap-6 md:gap-8 w-2/3 md:w-1/3">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden text-on-surface p-1 rounded hover:bg-surface-variant transition-colors flex items-center"
            title="Toggle Menu"
          >
            <span className="material-symbols-outlined text-2xl">
              {mobileMenuOpen ? "close" : "menu"}
            </span>
          </button>
          <span
            onClick={() => setActiveTab("all")}
            className="text-3xl font-handwriting font-bold tracking-wider text-on-surface -rotate-2 hover:rotate-0 transition-transform duration-300 cursor-pointer select-none whitespace-nowrap"
          >
            Canvas<span className="text-primary">.</span>
          </span>
          <div className="relative w-full max-w-md hidden md:block">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-sm transition-colors duration-300 group-focus-within:text-primary select-none">
              search
            </span>
            <input
              className="w-full bg-transparent border-b-2 border-outline focus:border-primary rounded-none py-1.5 pl-9 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant placeholder:font-handwriting focus:outline-none transition-all font-typewriter group"
              placeholder="dig through scraps..."
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center justify-end w-1/3 gap-4">
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 border border-outline border-dashed rounded-full text-on-surface transition-transform hover:rotate-12 flex items-center justify-center bg-surface"
            title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            <span className="material-symbols-outlined text-lg">
              {darkMode ? "light_mode" : "dark_mode"}
            </span>
          </button>
          <button
            onClick={openNew}
            className="font-handwriting text-xl text-primary hover:text-on-surface transition-all transform hover:-translate-y-1 hover:scale-105 active:scale-95 nav-link border-b border-transparent hover:border-primary flex items-center gap-1 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-base">add</span>
            + new clipping
          </button>
        </div>
      </nav>

      {/* Main Layout Container (Sidebar + Content below Header) */}
      <div className="flex flex-1 relative w-full">
        {/* Mobile Backdrop Overlay */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 top-20 bg-black/60 backdrop-blur-xs z-30 md:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* SideNavBar (Dynamically sizes to content without internal scrollbars) */}
        <aside
          className={`fixed md:sticky top-20 left-0 h-[calc(100vh-5rem)] min-w-[16rem] max-w-[22rem] w-auto flex-shrink-0 flex flex-col pt-8 pb-6 px-6 z-40 bg-surface-variant border-r-2 border-outline border-dashed shadow-xl transition-all duration-300 ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
          }`}
        >
          {/* Header Avatar with Tape */}
          <div className="flex flex-col gap-2 mb-8 relative group">
            <div
              className="tape transition-transform duration-300 group-hover:rotate-0"
              style={{ top: "-14px", left: "30%", transform: "rotate(5deg)", width: "60px" }}
            />
            <div className="w-24 h-24 bg-surface p-2 shadow-lg rotate-3 mx-auto transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105">
              <img
                className="w-full h-full object-cover grayscale sepia-[0.2] transition-all duration-500 group-hover:grayscale-0 group-hover:sepia-0"
                alt="Avatar"
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80"
              />
            </div>
            <span className="text-2xl font-handwriting font-bold text-center mt-2 text-on-surface transform -rotate-2 transition-transform duration-300 group-hover:rotate-0 whitespace-nowrap">
              My Stash
            </span>
          </div>

          {/* Main Category Tabs - Dynamically flows and adapts with zero scrollbars */}
          <div className="flex flex-col gap-3 flex-1 font-typewriter text-sm font-bold">
            {allTabs.map((tab) => {
              const isActive = activeTab === tab.key;
              const count =
                tab.key === "all"
                  ? inspos.length
                  : inspos.filter((i) => (i.category || "general").toLowerCase().trim() === tab.key).length;

              return (
                <a
                  key={tab.key}
                  href={`#${tab.key}`}
                  onClick={(e) => {
                    e.preventDefault();
                    setActiveTab(tab.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center justify-between px-3 py-1.5 rounded transition-all cursor-pointer whitespace-nowrap gap-2 ${
                    isActive
                      ? "text-primary bg-primary/10 border-l-4 border-primary transform translate-x-2 relative font-bold"
                      : "text-on-surface-variant hover:text-primary nav-link decoration-wavy underline-offset-4 hover:underline"
                  }`}
                >
                  <span className="truncate">{tab.label}</span>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <span className="text-[10px] opacity-50 font-typewriter">({count})</span>
                    {isActive && (
                      <span className="font-handwriting text-lg animate-pulse text-primary leading-none">
                        *
                      </span>
                    )}
                  </div>
                </a>
              );
            })}
          </div>

          {/* Sidebar Footer */}
          <div className="pt-4 border-t border-dashed border-outline text-xs text-on-surface-variant flex justify-between items-center whitespace-nowrap">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-xs">folder</span>
              [ STASH ]
            </span>
            <span>{inspos.length} total</span>
          </div>
        </aside>

        {/* Main Content Canvas Area */}
        <main
          className="flex-1 p-6 md:p-10 min-h-[calc(100vh-5rem)] relative overflow-hidden w-full"
          id="parallax-container"
          ref={containerRef}
        >
          {/* Decorative handwritten note */}
          <div
            className="hidden lg:block absolute top-6 right-12 font-handwriting text-2xl text-primary opacity-80 z-0 animate-wiggle parallax-layer select-none pointer-events-none"
            data-speed="0.05"
          >
            "needs more contrast!" -&gt;
          </div>

          {/* Mobile Search Bar in Content Area */}
          <div className="md:hidden mb-6">
            <div className="relative w-full">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-sm select-none">
                search
              </span>
              <input
                className="w-full bg-transparent border-b-2 border-outline focus:border-primary rounded-none py-1.5 pl-9 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant placeholder:font-handwriting focus:outline-none transition-all font-typewriter"
                placeholder="dig through scraps..."
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Empty State */}
          {filtered.length === 0 && (
            <div className="text-center py-24 px-4 border-2 border-dashed border-outline rounded-lg max-w-lg mx-auto mt-6">
              <span className="material-symbols-outlined text-5xl text-on-surface-variant opacity-40 block mb-3">
                content_cut
              </span>
              <h3 className="font-handwriting text-3xl font-bold mb-2 text-on-surface">
                {search ? "no scraps found for query." : "this stash is currently empty."}
              </h3>
              <p className="text-xs text-on-surface-variant mb-6 font-typewriter">
                {search
                  ? "try searching for different keywords or pick '> all_scraps'"
                  : "click '+ new clipping' or forward a reel via your telegram bot to paste inspiration here."}
              </p>
              <button
                onClick={openNew}
                className="font-handwriting text-2xl font-bold px-5 py-1.5 border-2 border-dashed border-primary text-primary transition-all hover:scale-105 inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-lg">post_add</span>
                + paste first scrap
              </button>
            </div>
          )}

          {/* Masonry Grid */}
          <div className="masonry-grid columns-1 sm:columns-2 lg:columns-3 xl:columns-4">
            {filtered.map((inspo, idx) => {
              const rot = cardRotations[idx % cardRotations.length];
              const speed = parallaxSpeeds[idx % parallaxSpeeds.length];
              const h = heights[(inspo.id?.charCodeAt(2) || idx) % heights.length];
              const seed = inspo.id
                ? inspo.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 1000
                : idx * 23;
              const isPinned = pinnedIds.has(inspo.id);
              const imgSrc = cardImages[inspo.id];
              const catConf = getCategoryConfig(inspo.category);

              // Determine if memo card or polaroid card
              const isMemo = !imgSrc && !inspo.link && inspo.notes && inspo.notes.length > 50;
              const isStack = !imgSrc && !inspo.link && inspo.title.toLowerCase().includes("stack");

              return (
                <div
                  key={inspo.id}
                  className="masonry-item animate-stamp-in parallax-layer group"
                  data-speed={speed}
                  style={{ animationDelay: `${(idx % 6) * 0.1}s` }}
                >
                  {/* Masking tape on top */}
                  <div
                    className="tape"
                    style={{
                      transform: `translateX(-50%) rotate(${rot > 0 ? "3deg" : "-2deg"})`,
                      left: idx % 2 === 0 ? "45%" : "50%",
                      width: idx % 3 === 0 ? "90px" : "80px",
                    }}
                  />

                  {isStack ? (
                    /* Stack Card Variant */
                    <div
                      className="stack-card p-6 shadow-md border-2 border-outline-variant border-dashed rotate-1 group"
                      style={{ transform: `rotate(${rot}deg)` }}
                    >
                      <h3 className="text-on-surface font-handwriting text-2xl font-bold mb-4 underline decoration-wavy group-hover:text-primary transition-colors">
                        {inspo.title}
                      </h3>
                      <div className="text-sm flex flex-col gap-2 font-typewriter text-on-surface-variant whitespace-pre-line">
                        {inspo.notes}
                      </div>
                      <div className="flex justify-between items-center mt-4 pt-2 border-t border-outline border-dashed text-xs">
                        <span className="font-handwriting text-lg text-primary">[clipping: {catConf.clip}]</span>
                        <div className="flex gap-2">
                          <button onClick={() => openEdit(inspo)} className="hover:underline text-on-surface flex items-center gap-0.5">
                            <span className="material-symbols-outlined text-xs">edit</span> edit
                          </button>
                          <button onClick={() => setDeleteConfirm(inspo.id)} className="text-error hover:underline flex items-center gap-0.5">
                            <span className="material-symbols-outlined text-xs">delete</span> del
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : isMemo ? (
                    /* Memo Card Variant */
                    <div
                      className="memo-card p-6 shadow-md -rotate-1 border border-outline/40 relative group"
                      style={{ transform: `rotate(${rot}deg)` }}
                    >
                      <div className="font-typewriter text-xs font-bold uppercase tracking-widest text-primary mb-2 border-b border-primary/30 inline-block group-hover:border-primary transition-colors">
                        Memo // {catConf.clip}
                      </div>
                      <h3 className="text-on-surface font-bold text-sm leading-tight mb-3">
                        {inspo.title}
                      </h3>
                      <p className="text-sm text-on-surface-variant leading-relaxed whitespace-pre-line">
                        {inspo.notes}
                      </p>
                      <div className="absolute -right-3 -bottom-3 font-handwriting text-2xl text-primary rotate-12 group-hover:scale-110 group-hover:rotate-[18deg] transition-transform duration-300">
                        IMPORTANT!
                      </div>
                      <div className="flex justify-between items-center mt-4 pt-2 border-t border-outline border-dashed text-xs opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEdit(inspo)} className="hover:underline text-on-surface flex items-center gap-0.5">
                          <span className="material-symbols-outlined text-xs">edit</span> edit
                        </button>
                        <button onClick={() => setDeleteConfirm(inspo.id)} className="text-error hover:underline flex items-center gap-0.5">
                          <span className="material-symbols-outlined text-xs">delete</span> del
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Polaroid Picture Card Variant */
                    <div
                      className="polaroid group"
                      style={{ transform: `rotate(${rot}deg)` }}
                    >
                      <div className="relative overflow-hidden">
                        <img
                          className="w-full h-auto object-cover grayscale-[25%] sepia-[15%] contrast-125 transition-all duration-500 group-hover:grayscale-0 group-hover:sepia-0"
                          style={{ height: `${h}px` }}
                          alt={inspo.title}
                          src={imgSrc || `https://picsum.photos/seed/${seed}/500/${h}`}
                          onError={(e) => {
                            e.target.src = `https://picsum.photos/seed/${seed}/500/${h}`;
                          }}
                        />
                        {isPinned && (
                          <span className="absolute top-2 right-2 text-primary drop-shadow bg-surface/80 p-1 rounded-full flex items-center justify-center">
                            <span className="material-symbols-outlined text-base">push_pin</span>
                          </span>
                        )}
                      </div>

                      <div className="pt-4 flex flex-col gap-1 relative">
                        <h3 className="text-on-surface font-handwriting text-2xl font-bold leading-tight group-hover:text-primary transition-colors duration-300">
                          {inspo.title}
                        </h3>

                        {inspo.notes && (
                          <p className="text-xs font-typewriter text-on-surface-variant line-clamp-3 leading-relaxed mt-0.5">
                            {inspo.notes}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-1 mt-1 font-handwriting text-lg text-primary">
                          <div className="flex gap-2">
                            <span className="hover:underline cursor-pointer">[clipping: {catConf.clip}]</span>
                            {inspo.category && inspo.category !== "general" && (
                              <span className="hover:underline cursor-pointer text-on-surface-variant">[tag: {inspo.category}]</span>
                            )}
                          </div>

                          {inspo.link && (
                            <a
                              href={inspo.link}
                              target="_blank"
                              rel="noreferrer"
                              className="font-handwriting text-sm text-on-surface-variant hover:text-primary transition-colors flex items-center gap-0.5"
                            >
                              <span>open link</span>
                              <span className="material-symbols-outlined text-xs">open_in_new</span>
                            </a>
                          )}
                        </div>

                        {/* Action Stamp Bar on Hover */}
                        <div className="flex items-center justify-between pt-2 mt-2 border-t border-dashed border-outline text-xs opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                          <div className="flex gap-3">
                            <button
                              onClick={() => openEdit(inspo)}
                              className="font-typewriter hover:underline text-on-surface cursor-pointer flex items-center gap-0.5"
                            >
                              <span className="material-symbols-outlined text-xs">edit</span> edit
                            </button>
                            {inspo.link && (
                              <button
                                onClick={() => copyLink(inspo.link, inspo.id)}
                                className="font-typewriter hover:underline text-on-surface cursor-pointer flex items-center gap-0.5"
                              >
                                <span className="material-symbols-outlined text-xs">
                                  {copiedId === inspo.id ? "check" : "content_copy"}
                                </span>
                                {copiedId === inspo.id ? "copied" : "copy"}
                              </button>
                            )}
                            <button
                              onClick={() => togglePin(inspo.id)}
                              className="font-typewriter hover:underline text-on-surface cursor-pointer flex items-center gap-0.5"
                            >
                              <span className="material-symbols-outlined text-xs">push_pin</span>
                              {isPinned ? "unpin" : "pin"}
                            </button>
                          </div>
                          <button
                            onClick={() => setDeleteConfirm(inspo.id)}
                            className="font-typewriter text-error hover:underline cursor-pointer flex items-center gap-0.5"
                          >
                            <span className="material-symbols-outlined text-xs">delete</span> del
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </main>
      </div>

      {/* Modal: New / Edit Scrapbook Clipping */}
      {open && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div className="w-full max-w-lg p-8 relative rounded shadow-2xl border-2 border-dashed border-outline bg-surface text-on-surface animate-fade-in-up">
            <div
              className="tape"
              style={{ top: "-15px", left: "50%", width: "100px", transform: "translateX(-50%) rotate(-1deg)" }}
            />

            <div className="flex justify-between items-center mb-6">
              <h3 className="font-handwriting text-3xl font-bold text-on-surface">
                {editingId ? "Edit Scrapbook Clipping" : "+ New Scrapbook Clipping"}
              </h3>
              <button
                onClick={() => setOpen(false)}
                className="text-on-surface-variant hover:text-on-surface flex items-center"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1 text-on-surface-variant">
                  Title / Idea Caption *
                </label>
                <input
                  required
                  className="w-full bg-transparent border-2 border-dashed border-outline p-2.5 text-sm font-typewriter text-on-surface focus:border-primary focus:outline-none"
                  placeholder="e.g. Voronoi Vase STL or Keycap Mold setup"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1 text-on-surface-variant">
                    Category
                  </label>
                  <select
                    className="w-full bg-surface border-2 border-dashed border-outline p-2.5 text-sm font-typewriter text-on-surface focus:border-primary focus:outline-none"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    <option value="coding">code_snippets (coding)</option>
                    <option value="3d">print_files (3D)</option>
                    <option value="resin">art_refs (resin)</option>
                    <option value="bike">bikes</option>
                    <option value="shopping">wishlist</option>
                    <option value="general">general</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleAiAutoTag}
                  disabled={aiLoading || !form.title}
                  className="p-2.5 border-2 border-dashed border-primary bg-primary/10 text-primary font-handwriting text-xl font-bold transition-all hover:scale-105 active:scale-95 disabled:opacity-40 flex items-center justify-center gap-1"
                >
                  <span className="material-symbols-outlined text-base">auto_awesome</span>
                  {aiLoading ? "Analyzing..." : "Groq AI Stamp"}
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1 text-on-surface-variant">
                  Web Link / Reel URL
                </label>
                <input
                  className="w-full bg-transparent border-2 border-dashed border-outline p-2.5 text-sm font-typewriter text-on-surface focus:border-primary focus:outline-none"
                  placeholder="https://instagram.com/reel/... or github link"
                  value={form.link}
                  onChange={(e) => setForm({ ...form, link: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1 text-on-surface-variant">
                  Typewriter Notes & Thoughts
                </label>
                <textarea
                  rows={3}
                  className="w-full bg-transparent border-2 border-dashed border-outline p-2.5 text-sm font-typewriter text-on-surface focus:border-primary focus:outline-none"
                  placeholder="Add step-by-step notes, prompt engineering snippets, or measurements..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-3 mt-4">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-5 py-2 border-2 border-dashed border-outline text-on-surface-variant font-typewriter text-xs uppercase hover:text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !form.title.trim()}
                  className="px-6 py-2 border-2 border-dashed border-primary bg-primary text-white font-handwriting text-2xl font-bold transition-transform hover:scale-105 disabled:opacity-40 flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-lg">push_pin</span>
                  {saving ? "Stamping..." : editingId ? "Update Clipping â†’" : "Pin to Stash â†’"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Delete Confirmation */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setDeleteConfirm(null)}
        >
          <div className="w-full max-w-sm p-6 text-center rounded border-2 border-dashed border-outline bg-surface text-on-surface shadow-2xl relative animate-stamp-in">
            <div
              className="tape"
              style={{ top: "-15px", left: "50%", width: "80px", transform: "translateX(-50%) rotate(3deg)" }}
            />

            <h3 className="font-handwriting text-3xl font-bold mb-2 text-error flex items-center justify-center gap-1">
              <span className="material-symbols-outlined text-2xl">delete_forever</span>
              Discard this scrap?
            </h3>
            <p className="text-xs opacity-75 font-typewriter mb-6 text-on-surface-variant">
              This clipping will be shredded and removed from your cloud database forever.
            </p>

            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-1.5 border-2 border-dashed border-outline text-on-surface font-typewriter text-xs"
              >
                Keep Scrap
              </button>
              <button
                onClick={() => handleDelete(deleteConfirm)}
                className="px-5 py-1.5 bg-error text-white font-handwriting text-xl font-bold border-2 border-error hover:opacity-90 flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-base">delete</span>
                Shred It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

