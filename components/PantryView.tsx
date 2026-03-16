import React, { useState } from 'react';
import { Package, Plus, ChefHat, Search, Sparkles, ArrowLeftRight, Layers } from 'lucide-react';
import { PantryItem } from '../types';
import PantryItemCard from './PantryItemCard';
import AddPantryItemDrawer from './AddPantryItemDrawer';
import { trackEvent } from '../services/analyticsService';

interface Props {
  pantryStock: PantryItem[];
  onToggleItem: (item: string) => void; // Keeps using string name for simple toggle
  onUpdateItem: (itemId: string, updates: Partial<PantryItem>) => void; // For quantity updates
  onBatchAdd: (items: string[]) => void;
  onClear: () => void;
  onCookFromPantry: () => void;
}

const QUICK_ESSENTIALS = [
  'Milk',
  'Eggs',
  'Bread',
  'Onion',
  'Potato',
  'Tomato',
  'Garlic',
  'Rice',
  'Oil',
  'Salt'
];

const SHELF_ORDER = ['Produce', 'Protein', 'Dairy', 'Pantry', 'Spices', 'Other'];

const PantryView: React.FC<Props> = ({ pantryStock, onToggleItem, onUpdateItem, onBatchAdd, onClear, onCookFromPantry }) => {
  const [newItem, setNewItem] = useState('');
  const [unknownIngredients, setUnknownIngredients] = useState<string[]>([]);
  const [auditMode, setAuditMode] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const normalizeName = (value: string) => value.toLowerCase().trim();

  const handleAddItem = () => {
    if (newItem.trim()) {
      const items = newItem.split(',').map(i => i.trim()).filter(i => i.length > 0);
      void trackEvent('pantry_add', { source: 'input', count: items.length });
      items.forEach(i => onToggleItem(i));
      setNewItem('');
    }
  };

  const sortedStock = [...pantryStock]
    .filter(i => i.name?.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);

  // Helper now uses object internally, but prop expects string[] for batch
  const handleBatchAdd = (items: string[]) => {
    onBatchAdd(items);
  };

  const manualAdd = (name: string) => {
    // Toggle logic in Dashboard checks existence. 
    // If we want "Add", we should ensure it adds.
    // Since Dashboard uses `togglePantryItem`, if we pass a name that EXISTS, it might remove it?
    // Wait, `onToggleItem` takes a string.
    // We need to implement `onAdd` prop or rely on `onBatchAdd`?
    // onBatchAdd takes string[]. Let's use that.
    onBatchAdd([name]);
    void trackEvent('pantry_add', { source: 'drawer', count: 1 });
  };

  const isInStock = (name: string) => {
    const target = normalizeName(name);
    return pantryStock.some(item => {
      const current = normalizeName(item.name);
      return current === target || current.includes(target) || target.includes(current);
    });
  };

  const groupedStock = sortedStock.reduce<Record<string, PantryItem[]>>((acc, item) => {
    const category = item.category || 'Pantry';
    if (!acc[category]) acc[category] = [];
    acc[category].push(item);
    return acc;
  }, {});

  const shelves = SHELF_ORDER
    .filter(category => groupedStock[category]?.length)
    .map(category => ({ category, items: groupedStock[category] }));

  const extraShelves = Object.keys(groupedStock)
    .filter(category => !SHELF_ORDER.includes(category))
    .map(category => ({ category, items: groupedStock[category] }));

  return (
    <div className="flex flex-col h-full bg-paper">
      <div className="p-4 border-b-2 border-ink bg-paper sticky top-0 z-20">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-3xl font-black uppercase text-ink leading-none">Manifest</h2>
            <p className="font-mono text-[10px] text-gray-500 uppercase mt-1">Operational Inventory</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                const next = !auditMode;
                setAuditMode(next);
                void trackEvent('pantry_audit_toggle', { enabled: next ? 1 : 0 });
              }}
              className={`px-4 py-2 font-black text-[10px] uppercase border-2 transition-all ${auditMode ? 'bg-red-500 text-white border-ink shadow-hard-sm' : 'bg-white text-ink border-ink'}`}
            >
              {auditMode ? 'Confirm Audit' : 'Inventory Audit'}
            </button>
            <div className="bg-ink text-white px-3 py-2 font-mono text-[10px] font-black border-2 border-ink">
              {pantryStock.length} UNIT
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search inventory..."
              className="w-full pl-9 pr-4 py-3 bg-white border-2 border-ink font-mono text-xs focus:outline-none"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          {!auditMode && (
            <button
              onClick={() => {
                setIsAddDrawerOpen(true);
                void trackEvent('pantry_add_open');
              }}
              className="bg-brand-500 text-white px-4 rounded-none border-2 border-ink shadow-hard active:translate-y-1 active:shadow-none hover:bg-brand-400 transition-all flex items-center justify-center"
            >
              <Plus size={20} strokeWidth={3} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 pb-32 space-y-4">
        {!auditMode && (
          <div className="bg-white border-2 border-ink p-4 shadow-hard-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-brand-600" />
                <p className="font-mono text-[10px] uppercase tracking-widest text-gray-500">Quick Capture</p>
              </div>
              <span className="font-mono text-[9px] uppercase text-gray-400">Tap to toggle</span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {QUICK_ESSENTIALS.map(item => {
                const active = isInStock(item);
                return (
                  <button
                    key={item}
                    onClick={() => {
                      void trackEvent('pantry_quick_toggle', { item });
                      onToggleItem(item);
                    }}
                    className={`whitespace-nowrap px-3 py-2 rounded-full border-2 text-[10px] font-bold uppercase transition ${active ? 'bg-brand-500 text-white border-ink shadow-hard-sm' : 'bg-white text-ink border-ink hover:bg-yellow-50'}`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {auditMode && (
          <div className="bg-red-50 border-2 border-red-300 p-4 rounded-xl shadow-hard-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-500 text-white flex items-center justify-center">
              <ArrowLeftRight size={16} />
            </div>
            <div>
              <p className="font-black uppercase text-xs text-red-700">Audit Mode Active</p>
              <p className="font-mono text-[10px] text-red-500">Swipe left to remove, swipe right to restock.</p>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs font-black uppercase text-ink">
          <Layers size={14} className="text-ink/60" />
          Smart Shelves
        </div>

        <div className="space-y-4">
          {[...shelves, ...extraShelves].map(({ category, items }) => (
            <div key={category} className="bg-white border-2 border-ink shadow-hard-sm p-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-mono text-[10px] font-bold uppercase text-ink">{category}</h3>
                <span className="text-[9px] font-mono uppercase text-gray-400">{items.length} items</span>
              </div>
              <div className="grid grid-cols-1 gap-3">
                {items.map(item => (
                  <PantryItemCard
                    key={item.id}
                    item={item}
                    onUpdate={(updates) => {
                      // Wire to the store action that updates item quantity
                      onUpdateItem(item.id, updates);
                    }}
                    onDelete={() => onToggleItem(item.name)} // Toggle removes if exists
                    onAddToGrocery={() => {
                      // TODO: Add to grocery list logic
                      console.log("Add to grocery", item.id);
                      onToggleItem(item.name); // Remove from pantry? Or keep?
                    }}
                  />
                ))}
              </div>
            </div>
          ))}

          {sortedStock.length === 0 && (
            <div className="w-full py-20 text-center opacity-10">
              <Package size={64} className="mx-auto mb-4" />
              <p className="font-black text-2xl uppercase">Zero Inventory</p>
            </div>
          )}
        </div>
      </div>

      <div className="fixed bottom-24 right-6 flex flex-col gap-3 items-end">
        <button
          onClick={() => {
            void trackEvent('pantry_cook_from_pantry');
            onCookFromPantry();
          }}
          className="bg-brand-500 text-white p-5 rounded-full border-4 border-ink shadow-hard flex items-center gap-3 transition-all hover:scale-105 active:scale-95"
        >
          <ChefHat size={24} strokeWidth={3} />
          <span className="font-black uppercase text-sm tracking-tighter">Kitchen Autopilot</span>
        </button>
      </div>
      <AddPantryItemDrawer
        isOpen={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        onAdd={manualAdd}
      />
    </div>
  );
};

export default PantryView;
