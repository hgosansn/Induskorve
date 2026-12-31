import { useState } from 'react';
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { CityStore } from '../../application/city-store';
import { toast } from 'sonner';

export function JoinCityDialog({
  store,
  onOpenChange,
}: {
  store: CityStore;
  onOpenChange(open: boolean): void;
}) {
  const mode = store((s) => s.mode),
    guestTemporary = store((s) => s.guestTemporary),
    nameOnly = store((s) => s.nameOnly),
    pending = store((s) => s.pending);
  const [name, setName] = useState(() => {
    if (store.getState().mode === 'live')
      return store.getState().suggestedName ?? '';
    try {
      return localStorage.getItem('onecity-name') ?? '';
    } catch {
      return '';
    }
  });
  return (
    <DialogContent className="sm:max-w-sm">
      <DialogHeader>
        <div className="welcome-crew" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <DialogTitle>Join the city</DialogTitle>
        <DialogDescription>
          Choose a name. Your pedestrian joins the streets, and you can start
          building.
        </DialogDescription>
      </DialogHeader>
      <form
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await store.getState().join(name);
            try {
              if (mode === 'local')
                localStorage.setItem('onecity-name', name.trim());
            } catch {
              /* Session remains usable without storage. */
            }
            onOpenChange(false);
            toast.success(`Welcome, ${name.trim()}.`);
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : 'Could not join.',
            );
          }
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="citizen-name">Citizen name</Label>
          <Input
            id="citizen-name"
            name="nickname"
            autoComplete="nickname"
            placeholder="Your name"
            required
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            type="button"
            onClick={() => onOpenChange(false)}
          >
            Keep watching
          </Button>
          <Button type="submit" disabled={!name.trim() || pending}>
            {pending ? 'Joining…' : 'Enter the city ↗'}
          </Button>
        </DialogFooter>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {guestTemporary
          ? 'Your name is public. This browser could not save your identity. You will lose access to this citizen when you reload or leave.'
          : nameOnly
            ? 'Your name is public. This browser remembers your citizen. Clearing site data removes your access to it.'
            : mode === 'live'
              ? 'Your citizen belongs to your signed-in account. Contributions are saved to the shared city.'
              : 'This local city and your name are saved in this browser.'}
      </p>
    </DialogContent>
  );
}
