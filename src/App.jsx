import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence, animate } from 'framer-motion';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Plus, Trash, Check } from 'lucide-react';

const STORAGE_KEY = 'shin-bookkeeper:v_director_cut_fixed';
const defaultSources = [ '餐饮', '交通', '娱乐', '学习', '业务', '工资', '兼职', '投资', '其他' ];
const currencies = [
   { code: 'CNY', symbol: '¥', name: '人民币' },
   { code: 'USD', symbol: '$', name: '美元' },
   { code: 'EUR', symbol: '€', name: '欧元' },
];

// --- ALL HELPER COMPONENTS & FUNCTIONS MOVED TO THE TOP ---

// 1. localStorage Custom Hook
function useLocalStorage(key, initial) {
   const [state, setState] = useState(() => {
     try {
       const raw = localStorage.getItem(key);
       return raw ? JSON.parse(raw) : initial;
     } catch (e) { console.error(e); return initial; }
   });
   useEffect(() => {
     try {
       localStorage.setItem(key, JSON.stringify(state));
     } catch (e) { console.error(e); }
   }, [key, state]);
   return [state, setState];
}

// 2. Number Ticker Animation Component
function AnimatedNumber({ value }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const controls = animate(parseFloat(node.textContent) || 0, value, {
      duration: 0.8,
      ease: "easeOut",
      onUpdate(latest) {
        node.textContent = latest.toFixed(2);
      }
    });
    return () => controls.stop();
  }, [value]);
  return <span ref={ref}>{value.toFixed(2)}</span>;
}

// 3. Ripple Effect Button Component
function RippleButton({ children, onClick, className = '', ...props }) {
    const [ripples, setRipples] = useState([]);

    const handleClick = (event) => {
        const button = event.currentTarget;
        const rect = button.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const x = event.clientX - rect.left - size / 2;
        const y = event.clientY - rect.top - size / 2;
        const newRipple = { x, y, size, id: Date.now() };

        setRipples([...ripples, newRipple]);
        if (onClick) onClick(event);
    };

    useEffect(() => {
        if (ripples.length > 0) {
            const timer = setTimeout(() => {
                setRipples(ripples.slice(1));
            }, 600);
            return () => clearTimeout(timer);
        }
    }, [ripples]);

    return (
        <button className={`ripple-button ${className}`} onClick={handleClick} {...props}>
            {children}
            {ripples.map(ripple => (
                <span key={ripple.id} className="ripple" style={{ left: ripple.x, top: ripple.y, width: ripple.size, height: ripple.size }} />
            ))}
        </button>
    );
}

// --- MAIN APP COMPONENT ---
export default function App() {
   const [data, setData] = useLocalStorage(STORAGE_KEY, { transactions: [], sources: defaultSources, currency: currencies[0] });
   const [form, setForm] = useState({ type: 'expense', amount: '', source: defaultSources[0], customSource: '', note: '', date: new Date().toISOString().slice(0, 10) });
   const [filterQ, setFilterQ] = useState('');
   const [isSubmitting, setIsSubmitting] = useState(false);

   const containerRef = useRef(null);
   const canvasRef = useRef(null);
   const particlesRef = useRef([]);
   const rafRef = useRef(null);
   const mousePosRef = useRef({ x: 0, y: 0 });

   const transactions = data.transactions.slice().sort((a,b) => new Date(b.date) - new Date(a.date));
   const summary = useMemo(() => {
     const s = { income: 0, expense: 0 };
     data.transactions.forEach(t => {
        if(t.type === 'income') s.income += t.amount;
        else s.expense += t.amount;
     });
     s.balance = s.income - s.expense;
     return s;
   }, [data.transactions]);
   
   const spawnParticle = useCallback((x, y) => {
     const count = 7 + Math.random() * 8;
     for (let i = 0; i < count; i++) {
        const size = 10 + Math.random() * 8;
        particlesRef.current.push({
          id: Date.now() + Math.random(),
          x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 50,
          vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 1,
          width: size * 2.2, height: size, life: 1.0, opacity: 0.8 + Math.random() * 0.2,
          rotation: Math.random() * Math.PI * 2, spin: (Math.random() - 0.5) * 0.04,
          flipAngle: Math.random() * Math.PI * 2, flipSpeed: (Math.random() - 0.5) * 0.1,
          swayPhase: Math.random() * Math.PI * 2, swaySpeed: 0.01 + Math.random() * 0.03,
          swayAmplitude: 0.5 + Math.random() * 1.5, drag: 0.98,
        });
     }
   }, []);

   useEffect(() => {
     const canvas = canvasRef.current;
     const ctx = canvas?.getContext('2d');
     if (!canvas || !ctx) return;
     const resize = () => {
       const r = containerRef.current?.getBoundingClientRect();
       if (r) { canvas.width = Math.floor(r.width); canvas.height = Math.floor(r.height); }
     };
     resize();
     window.addEventListener('resize', resize);
     
     const gravity = 0.015;
     const floorFriction = 0.95;

     const loop = () => {
       ctx.clearRect(0, 0, canvas.width, canvas.height);
       const ps = particlesRef.current;

       for (let i = ps.length - 1; i >= 0; i--) {
         const p = ps[i];
         p.vy += gravity; p.rotation += p.spin; p.flipAngle += p.flipSpeed; p.swayPhase += p.swaySpeed;
         p.x += p.vx + Math.sin(p.swayPhase) * p.swayAmplitude; p.y += p.vy;
         p.vx *= p.drag; p.vy *= p.drag; p.spin *= 0.99; p.flipSpeed *= 0.99;
         const floorY = canvas.height - p.height / 2;
         if (p.y > floorY) {
           p.y = floorY; p.vy = 0; p.vx *= floorFriction; p.spin *= floorFriction; p.swayAmplitude *= floorFriction;
           if (Math.abs(Math.cos(p.flipAngle)) > 0.1) { p.flipSpeed *= floorFriction; } else { p.flipSpeed = 0; }
         }
         ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rotation);
         const perspective = Math.cos(p.flipAngle); const drawnWidth = p.width * Math.abs(perspective);
         ctx.globalAlpha = p.opacity * p.life;
         const billGradient = ctx.createLinearGradient(-drawnWidth/2, 0, drawnWidth/2, 0);
         billGradient.addColorStop(0, '#6A9F6D'); billGradient.addColorStop(0.5, '#A9D8B1'); billGradient.addColorStop(1, '#6A9F6D');
         ctx.fillStyle = billGradient; ctx.fillRect(-drawnWidth / 2, -p.height / 2, drawnWidth, p.height);
         if (drawnWidth > p.width * 0.2) {
            ctx.fillStyle = `rgba(0,0,0,${0.5 * Math.abs(perspective)})`; ctx.font = `bold ${p.height * 0.8}px serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 2);
         }
         ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1; ctx.strokeRect(-drawnWidth / 2, -p.height / 2, drawnWidth, p.height);
         ctx.restore(); p.life -= 0.001; if (p.life <= 0) { ps.splice(i, 1); }
       }
       rafRef.current = requestAnimationFrame(loop);
     };
     rafRef.current = requestAnimationFrame(loop);
     return () => { if(rafRef.current) cancelAnimationFrame(rafRef.current); window.removeEventListener('resize', resize); };
   }, []);

   useEffect(() => {
     const onClick = (e) => {
       const rect = containerRef.current?.getBoundingClientRect();
       if(rect) spawnParticle(e.clientX - rect.left, e.clientY - rect.top);
     };
     const onMouseMove = (e) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if(rect) {
            mousePosRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
            containerRef.current.style.setProperty('--mouse-x', `${mousePosRef.current.x}px`);
            containerRef.current.style.setProperty('--mouse-y', `${mousePosRef.current.y}px`);
        }
     }
     const el = containerRef.current;
     el?.addEventListener('click', onClick);
     el?.addEventListener('mousemove', onMouseMove);
     return () => {
        el?.removeEventListener('click', onClick);
        el?.removeEventListener('mousemove', onMouseMove);
    }
   }, [spawnParticle]);

   const addTransaction = (tx) => setData(d => ({ ...d, transactions: [tx, ...d.transactions] }));
   const removeTransaction = (id) => setData(d => ({ ...d, transactions: d.transactions.filter(t=>t.id!==id) }));
   const handleSubmit = (e) => {
     e.preventDefault();
     const amt = parseFloat(form.amount);
     if (isNaN(amt) || amt <= 0) return alert('请输入有效的正数金额');
     let source = form.source;
     if (source === '其他' && form.customSource.trim()) { source = form.customSource.trim(); }
     if (source === '其他' && !form.customSource.trim()) return alert('请选择或输入来源');
     addTransaction({ id: 'tx_' + Date.now(), type: form.type, amount: amt, source, note: form.note, date: form.date });
     setForm({ ...form, amount: '', note: '', customSource: '' });
     setIsSubmitting(true);
     setTimeout(() => setIsSubmitting(false), 1500);
   };
   const addSource = (s) => {
     if (!s.trim()) return;
     if (!data.sources.includes(s.trim())) {
        setData(d => ({ ...d, sources: [...d.sources, s.trim()] }));
        setForm(f => ({...f, source: s.trim()}));
     }
   };
   const monthlyTrend = useMemo(() => {
     const map = {};
     data.transactions.forEach(t => {
       const m = t.date.slice(0, 7);
       map[m] = map[m] || { month: m, income: 0, expense: 0 };
       if(t.type === 'income') map[m].income += t.amount;
       else map[m].expense += t.amount;
     });
     return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
   }, [data.transactions]);

   const exportJSON = () => { /* ... */ };
   const importJSON = (file) => { /* ... */ };
   
   const filteredTransactions = useMemo(() => {
      if (!filterQ) return transactions;
      const lowerCaseQ = filterQ.toLowerCase();
      return transactions.filter(t => (t.note?.toLowerCase() || '').includes(lowerCaseQ) || (t.source?.toLowerCase() || '').includes(lowerCaseQ));
   }, [filterQ, transactions]);

   return (
     <>
     <div ref={containerRef} className="app-container">
       <canvas ref={canvasRef} id="particle-canvas" />

       <div className="main-content">
         <header className="app-header">
           <h1 className="app-title">记账小站 · 科技版</h1>
           <div className="header-controls">
             <span className="currency-label">货币</span>
             <select value={data.currency.code} onChange={(e) => {
               const c = currencies.find(x => x.code === e.target.value);
               if (c) setData(d => ({ ...d, currency: c }));
             }} className="control-base currency-select">
               {currencies.map(c => <option key={c.code} value={c.code}>{c.symbol} {c.name}</option>)}
             </select>
             <div className={`balance-display ${summary.balance >= 0 ? 'balance-positive' : 'balance-negative'}`}>
               {data.currency.symbol} <AnimatedNumber value={summary.balance} />
             </div>
           </div>
         </header>

         <main className="app-main">
           <section className="card form-section">
             <form onSubmit={handleSubmit} className="form-content">
               <div className="button-group">
                 <RippleButton type="button" onClick={() => setForm({ ...form, type: 'expense' })} className={`control-base type-button ${form.type === 'expense' ? 'active-expense' : ''}`}>支出</RippleButton>
                 <RippleButton type="button" onClick={() => setForm({ ...form, type: 'income' })} className={`control-base type-button ${form.type === 'income' ? 'active-income' : ''}`}>收入</RippleButton>
               </div>
               <input placeholder="金额" type="number" className="control-base" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} />
               <div>
                 <select value={form.source} onChange={e => setForm({ ...form, source: e.target.value })} className="control-base">
                   {data.sources.map(s => <option key={s} value={s}>{s}</option>)}
                 </select>
                 {form.source === '其他' && (
                   <div className="custom-source-group">
                     <input placeholder="自定义来源" className="control-base" value={form.customSource} onChange={e => setForm({ ...form, customSource: e.target.value })} />
                     <RippleButton type="button" onClick={() => addSource(form.customSource)} className="control-base save-source-button">保存</RippleButton>
                   </div>
                 )}
               </div>
               <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className="control-base" style={{ colorScheme: 'dark' }}/>
               <input placeholder="备注" className="control-base" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} />
               <RippleButton type="submit" className={`control-base add-button ${isSubmitting ? 'is-submitting' : ''}`}>
                 {isSubmitting ? <motion.div key="check" initial={{ scale: 0 }} animate={{ scale: 1 }}><Check size={16}/></motion.div> : <motion.div key="plus" initial={{ scale: 0 }} animate={{ scale: 1 }} className="add-button-content"><Plus size={16}/> <span>添加</span></motion.div>}
               </RippleButton>
               <div className="io-buttons">
                 <RippleButton type="button" onClick={exportJSON} className="control-base io-button">导出</RippleButton>
                 <label className="ripple-button control-base io-button">
                    导入 <input type="file" accept="application/json" style={{ display: 'none' }} onChange={e => e.target.files && importJSON(e.target.files[0])} />
                 </label>
               </div>
             </form>
           </section>

           <section className="card list-section">
             <div className="list-header">
               <h2 className="section-title">明细</h2>
               <input placeholder="搜索备注/来源" value={filterQ} onChange={e => setFilterQ(e.target.value)} className="control-base search-input" />
             </div>
             <div className="transaction-list">
                <AnimatePresence>
                  {filteredTransactions.map(tx => (
                    <motion.div key={tx.id} layout initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20, transition: { duration: 0.2 } }} className="transaction-item">
                      <div className="transaction-details">
                        <div className="transaction-source">{tx.source} <span className="transaction-note">· {tx.note}</span></div>
                        <div className="transaction-date">{tx.date}</div>
                      </div>
                      <div className="transaction-actions">
                        <div className={`transaction-amount ${tx.type === 'income' ? 'income-color' : 'expense-color'}`}>
                          {tx.type === 'income' ? '+' : '-'} {data.currency.symbol}{tx.amount.toFixed(2)}
                        </div>
                        <RippleButton type="button" onClick={() => removeTransaction(tx.id)} className="control-base delete-button"> <Trash size={16}/> </RippleButton>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
             </div>
             <div className="summary-cards">
                <div className="card-inner">
                    <h3 className="section-title">月度趋势</h3>
                    <div style={{ width: '100%', height: 200 }}>
                      <ResponsiveContainer>
                        <LineChart data={monthlyTrend} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                          <XAxis dataKey="month" stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false}/>
                          <YAxis stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false}/>
                          <Tooltip contentStyle={{ backgroundColor: 'rgba(20, 20, 20, 0.8)', border: '1px solid #444', borderRadius: '8px' }}/>
                          <Line type="monotone" dataKey="income" name="收入" stroke="#34D399" strokeWidth={2}/>
                          <Line type="monotone" dataKey="expense" name="支出" stroke="#FB7185" strokeWidth={2}/>
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                </div>
                <div className="card-inner">
                    <h3 className="section-title">汇总</h3>
                    <div className="summary-details">
                        <div className="summary-row"><span>收入</span><span>{data.currency.symbol}<AnimatedNumber value={summary.income} /></span></div>
                        <div className="summary-row"><span>支出</span><span>{data.currency.symbol}<AnimatedNumber value={summary.expense} /></span></div>
                        <div className="summary-row summary-balance-row"><span>余额</span><span>{data.currency.symbol}<AnimatedNumber value={summary.balance} /></span></div>
                    </div>
                </div>
             </div>
           </section>
         </main>

         <footer className="app-footer">
           说明：数据保存在本地 localStorage。如需后端同步我可继续帮你接入 Firebase/Supabase。
         </footer>
       </div>
     </div>
     
     <style>{`
        :root {
            --bg-grad-start: #111827; --bg-grad-mid: #1f2937; --bg-grad-end: #000000;
            --text-main: #FFFFFF; --text-secondary: #9CA3AF; --text-tertiary: #6B7280;
            --border-color: #374151; --control-bg: rgba(55, 65, 81, 0.5);
            --card-bg-1: rgba(30, 30, 30, 0.9); --card-bg-2: rgba(20, 20, 20, 0.85);
            --income-color: #34D399; --expense-color: #EF4444;
            --accent-yellow: #FBBF24; --accent-purple: #818CF8; --accent-pink: #F472B6;
            --mouse-x: 50%; --mouse-y: 50%;
        }
        html, body, #root { height: 100%; margin: 0; padding: 0; overflow: hidden; }
        body { background-color: var(--bg-grad-end); color: var(--text-main); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; }
        .app-container {
            height: 100%; padding: 1.5rem; position: relative; display: flex; flex-direction: column; box-sizing: border-box; cursor: default;
            background-image: radial-gradient(circle at var(--mouse-x) var(--mouse-y), rgba(129, 140, 248, 0.1), transparent 30vw), linear-gradient(to bottom right, var(--bg-grad-start), var(--bg-grad-mid), var(--bg-grad-end));
            transition: background-position 0.2s ease-out;
        }
        .app-container::before { content: ''; position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: linear-gradient(175deg, rgba(236, 72, 153, 0.2) 0%, rgba(37, 99, 235, 0) 40%), linear-gradient(285deg, rgba(52, 211, 153, 0.2) 0%, rgba(37, 99, 235, 0) 40%); animation: aurora 30s linear infinite; z-index: 0; }
        @keyframes aurora { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        #particle-canvas { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 20; }
        .main-content { width: 100%; display: flex; flex-direction: column; position: relative; z-index: 10; flex-grow: 1; overflow: hidden; }
        .app-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-bottom: 1.5rem; flex-shrink: 0; gap: 1rem; }
        .app-title { font-size: 1.875rem; font-weight: 800; letter-spacing: 0.025em; }
        .header-controls { display: flex; align-items: center; gap: 0.75rem; }
        .balance-display { padding: 0.5rem 1rem; border-radius: 9999px; font-weight: 700; display: flex; gap: 0.25rem;}
        .balance-positive { background-color: var(--income-color); color: black; }
        .balance-negative { background-color: var(--expense-color); color: white; }
        .app-main { display: flex; flex-wrap: wrap; gap: 1.5rem; flex-grow: 1; overflow: auto; min-height: 0; }
        .card { padding: 1rem; border-radius: 1rem; border: 1px solid rgba(255,255,255,0.05); display: flex; flex-direction: column; min-height: 0; background: linear-gradient(180deg, var(--card-bg-1), var(--card-bg-2));}
        .form-section { flex: 1 1 340px; min-width: 320px; }
        .list-section { flex: 2 1 500px; min-width: 320px; }
        .form-content { display: flex; flex-direction: column; gap: 0.75rem; }
        .control-base { width: 100%; padding: 0.5rem 0.75rem; background-color: var(--control-bg); border: 1px solid var(--border-color); border-radius: 0.75rem; color: var(--text-main); transition: all 0.2s ease-in-out; box-sizing: border-box; }
        .control-base:focus { outline: none; border-color: var(--accent-purple); box-shadow: 0 0 0 2px rgba(129, 140, 248, 0.5); }
        select.control-base { -webkit-appearance: none; appearance: none; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='rgba(209, 213, 219, 0.7)' viewBox='0 0 16 16'%3E%3Cpath fill-rule='evenodd' d='M1.646 4.646a.5.5 0 0 1 .708 0L8 10.293l5.646-5.647a.5.5 0 0 1 .708.708l-6 6a.5.5 0 0 1-.708 0l-6-6a.5.5 0 0 1 0-.708z'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 0.75rem center; }
        .button-group { display: flex; gap: 0.5rem; }
        .type-button { background-color: transparent; }
        .type-button.active-expense { background-color: var(--expense-color); border-color: var(--expense-color); }
        .type-button.active-income { background-color: var(--income-color); border-color: var(--income-color); }
        .custom-source-group { display: flex; gap: 0.5rem; margin-top: 0.5rem; }
        .save-source-button, .add-button, .io-button { position: relative; }
        .save-source-button::before, .add-button::before, .io-button::before { content: ''; position: absolute; inset: -2px; border-radius: 0.85rem; background: radial-gradient(circle, rgba(255,255,255,0.4), transparent); opacity: 0; transition: opacity 0.3s; z-index: 0; animation: breathe 4s ease-in-out infinite; }
        .save-source-button:hover::before, .add-button:hover::before, .io-button:hover::before { opacity: 1; }
        @keyframes breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.5); } }
        .save-source-button { background-image: linear-gradient(to right, var(--accent-yellow), #FDE68A); color: black; font-weight: 700; flex-shrink: 0; width: auto; }
        .add-button { background-image: linear-gradient(to right, var(--accent-purple), var(--accent-pink)); font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 0.5rem; }
        .add-button.is-submitting { background-image: linear-gradient(to right, var(--income-color), #6ee7b7); }
        .add-button-content { display: flex; align-items: center; gap: 0.5rem; }
        .io-buttons { display: flex; gap: 0.5rem; margin-top: 0.5rem; }
        .io-button { background-color: #4B5563; text-align: center; }
        .list-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; flex-shrink: 0; gap: 0.5rem; }
        .section-title { font-size: 1.25rem; font-weight: 600; }
        .search-input { width: auto; }
        .transaction-list { flex-grow: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 0.5rem; padding-right: 0.25rem; }
        .transaction-item { display: flex; align-items: center; justify-content: space-between; padding: 0.75rem; border-radius: 0.75rem; border: 1px solid var(--border-color); background: linear-gradient(90deg, rgba(10,10,10,0.6), rgba(25,25,25,0.6)); flex-shrink: 0; transition: all 0.2s ease-out; }
        .transaction-item:hover { transform: translateY(-4px); box-shadow: 0 0 20px rgba(129, 140, 248, 0.2); border-color: rgba(129, 140, 248, 0.4); }
        .transaction-actions { display: flex; align-items: center; gap: 0.75rem; }
        .transaction-amount { font-weight: 700; white-space: nowrap; }
        .income-color { color: var(--income-color); }
        .expense-color { color: var(--expense-color); }
        .delete-button { padding: 0.5rem; border-radius: 9999px; background-color: #4B5563; }
        .summary-cards { margin-top: 1rem; display: grid; gap: 1rem; flex-shrink: 0; grid-template-columns: 1fr; }
        @media (min-width: 500px) { .summary-cards { grid-template-columns: 1fr 1fr; } }
        .card-inner { padding: 1rem; border-radius: 0.75rem; background: linear-gradient(180deg, rgba(12,12,12,0.85), rgba(20,20,20,0.85)); }
        .summary-details { display: flex; flex-direction: column; gap: 0.5rem; }
        .summary-row { display: flex; justify-content: space-between; font-size: 0.875rem; color: var(--text-secondary); }
        .summary-balance-row { font-weight: 700; font-size: 1rem; color: var(--text-main); border-top: 1px solid var(--border-color); padding-top: 0.5rem; margin-top: 0.25rem;}
        .app-footer { text-align: center; font-size: 0.875rem; color: var(--text-tertiary); margin-top: 1.5rem; flex-shrink: 0; }
        .ripple-button { position: relative; overflow: hidden; cursor: pointer; }
        .ripple { position: absolute; border-radius: 50%; background: rgba(255, 255, 255, 0.3); transform: scale(0); animation: ripple 600ms linear; }
        @keyframes ripple { to { transform: scale(4); opacity: 0; } }
     `}</style>
     </>
   );
}