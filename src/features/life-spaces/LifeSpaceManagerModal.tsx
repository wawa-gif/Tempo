import { useState } from 'react';
import { Archive, FolderPlus, Plus, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCategories, useLifeSpaces } from '@/hooks/useLiveData';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { db } from '@/services/database/db';
import { createId } from '@/lib/utils';
import { SPACE_ICON_OPTIONS, SpaceIcon } from '@/components/shared/SpaceIcon';

const COLOR_PRESETS = [
  '#5B7C65',
  '#5B7894',
  '#B57B4A',
  '#8E6B9E',
  '#B35C5C',
  '#4D8B8B',
  '#8C7A4B',
  '#6E7F5E',
];

export function LifeSpaceManagerModal() {
  const open = useUiStore((s) => s.spaceManagerOpen);
  const setOpen = useUiStore((s) => s.setSpaceManagerOpen);
  const pushToast = useUndoStore((s) => s.pushToast);
  const spaces = useLifeSpaces();
  const categories = useCategories();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(COLOR_PRESETS[0]!);
  const [newIcon, setNewIcon] = useState('Compass');
  const [catInputs, setCatInputs] = useState<Record<string, string>>({});

  const handleAddSpace = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    await db.lifeSpaces.put({
      id: createId('space'),
      name: trimmed,
      color: newColor,
      icon: newIcon,
      weeklyBudgetMinutes: 6 * 60,
      sortOrder: spaces.length,
      createdAt: now,
      updatedAt: now,
    });
    setNewName('');
    pushToast({ message: `Created "${trimmed}" space`, tone: 'success' });
  };

  const handleRenameSpace = async (id: string, name: string) => {
    await db.lifeSpaces.update(id, { name, updatedAt: new Date().toISOString() });
  };

  const handleUpdateColor = async (id: string, color: string) => {
    await db.lifeSpaces.update(id, { color, updatedAt: new Date().toISOString() });
  };

  const handleArchiveSpace = async (id: string, name: string) => {
    await db.lifeSpaces.update(id, { archivedAt: new Date().toISOString() });
    pushToast({
      message: `Archived "${name}"`,
      undo: async () => {
        await db.lifeSpaces.update(id, { archivedAt: undefined });
      },
    });
  };

  const handleAddCategory = async (spaceId: string) => {
    const name = (catInputs[spaceId] ?? '').trim();
    if (!name) return;
    await db.categories.put({
      id: createId('cat'),
      spaceId,
      name,
      sortOrder: categories.filter((c) => c.spaceId === spaceId).length,
    });
    setCatInputs((prev) => ({ ...prev, [spaceId]: '' }));
  };

  const handleDeleteCategory = async (id: string) => {
    await db.categories.delete(id);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Life Spaces & Categories</DialogTitle>
          <DialogDescription>
            Organizational layers that cut across Today, Calendar, Projects, and Insights.
          </DialogDescription>
        </DialogHeader>

        {/* Create new space */}
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-3 mb-4">
          <div className="flex gap-2">
            <Input
              placeholder="New space name (e.g., Health, Creative, Side Quest)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleAddSpace()}
            />
            <Button variant="primary" onClick={() => void handleAddSpace()}>
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-[var(--muted)] mr-1">Color</span>
            {COLOR_PRESETS.map((c) => (
              <button
                key={c}
                onClick={() => setNewColor(c)}
                aria-label={`Select color ${c}`}
                className={`h-5 w-5 rounded-full cursor-pointer transition-transform ${
                  newColor === c ? 'ring-2 ring-offset-2 ring-[var(--ink-strong)] scale-110' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {SPACE_ICON_OPTIONS.slice(0, 12).map((iconName) => (
              <button
                key={iconName}
                onClick={() => setNewIcon(iconName)}
                aria-label={`Select icon ${iconName}`}
                className={`rounded-[var(--radius-xs)] p-1.5 cursor-pointer transition-colors ${
                  newIcon === iconName
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface)]'
                }`}
              >
                <SpaceIcon name={iconName} className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </div>

        {/* Existing spaces */}
        <div className="space-y-3">
          {spaces.map((sp) => {
            const spCats = categories.filter((c) => c.spaceId === sp.id);
            return (
              <div
                key={sp.id}
                className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-xs)]"
                    style={{ backgroundColor: `color-mix(in srgb, ${sp.color} 18%, transparent)` }}
                  >
                    <SpaceIcon name={sp.icon} className="h-4 w-4" style={{ color: sp.color }} />
                  </div>
                  <Input
                    value={sp.name}
                    onChange={(e) => void handleRenameSpace(sp.id, e.target.value)}
                    className="h-8 text-sm font-medium border-transparent hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] px-2"
                  />
                  <input
                    type="color"
                    aria-label={`${sp.name} color`}
                    value={sp.color}
                    onChange={(e) => void handleUpdateColor(sp.id, e.target.value)}
                    className="h-7 w-7 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Archive ${sp.name}`}
                    onClick={() => void handleArchiveSpace(sp.id, sp.name)}
                  >
                    <Archive className="h-3.5 w-3.5 text-[var(--muted)]" />
                  </Button>
                </div>

                {/* Categories */}
                <div className="pl-10 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {spCats.map((cat) => (
                      <span
                        key={cat.id}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs text-[var(--ink)]"
                      >
                        {cat.name}
                        <button
                          onClick={() => void handleDeleteCategory(cat.id)}
                          aria-label={`Remove category ${cat.name}`}
                          className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      placeholder="Add category..."
                      value={catInputs[sp.id] ?? ''}
                      onChange={(e) =>
                        setCatInputs((prev) => ({ ...prev, [sp.id]: e.target.value }))
                      }
                      onKeyDown={(e) => e.key === 'Enter' && void handleAddCategory(sp.id)}
                      className="h-7 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => void handleAddCategory(sp.id)}
                    >
                      <FolderPlus className="h-3 w-3" />
                      Add
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
