import { useState } from 'react';
import { Pencil, UserPlus } from 'lucide-react';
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
import type { Citizen } from '../../domain/city/model';
import { toast } from 'sonner';
import { guestLabel } from './guest-label';

export function JoinCityDialog({
  store,
  onOpenChange,
}: {
  store: CityStore;
  onOpenChange(open: boolean): void;
}) {
  const mode = store((s) => s.mode),
    guestTemporary = store((s) => s.guestTemporary),
    profiles = store((s) => s.guestProfiles),
    nameOnly = store((s) => s.nameOnly),
    pending = store((s) => s.pending),
    ready = store((s) => s.mode !== 'live' || s.connectionStatus === 'ready');
  const [form, setForm] = useState<'choose' | 'create' | Citizen>(
    profiles?.length ? 'choose' : 'create',
  );
  const rename = typeof form === 'object' ? form : null;
  const [name, setName] = useState(() => {
    if (nameOnly) return '';
    if (mode === 'live') return store.getState().suggestedName ?? '';
    try {
      return localStorage.getItem('onecity-name') ?? '';
    } catch {
      return '';
    }
  });

  async function enter(profile?: Citizen) {
    const state = store.getState();
    try {
      if (profile && state.resumeGuest) {
        await state.resumeGuest(profile.id, rename ? name.trim() : undefined);
      } else {
        await state.join(name);
      }
      if (mode === 'local') {
        try {
          localStorage.setItem('onecity-name', name.trim());
        } catch {
          /* Session remains usable without storage. */
        }
      }
      onOpenChange(false);
      const { world, citizenId, guestTemporary } = store.getState();
      const citizen = world.citizens.find((c) => c.id === citizenId);
      toast.success(`Welcome, ${citizen?.name ?? name.trim()}.`);
      if (guestTemporary)
        toast.warning('This citizen could not be saved in this browser.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not join.');
    }
  }

  return (
    <DialogContent className="sm:max-w-sm">
      <DialogHeader>
        <div className="welcome-crew" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <DialogTitle className="[overflow-wrap:anywhere]">
          {form === 'choose'
            ? 'Welcome back'
            : rename
              ? `Rename ${guestLabel(rename, profiles ?? [])}`
              : profiles?.length
                ? 'New citizen'
                : 'Join the city'}
        </DialogTitle>
        <DialogDescription>
          {form === 'choose'
            ? 'Choose a citizen for this tab. You can play as someone else in another tab.'
            : rename
              ? 'This changes your public name in every tab using this citizen.'
              : profiles?.length
                ? 'Choose a public name. Your other citizens will keep their names and buildings.'
                : 'Choose a name. Your pedestrian joins the streets, and you can start building.'}
        </DialogDescription>
      </DialogHeader>
      {form === 'choose' ? (
        <div className="grid min-w-0 gap-3">
          {profiles?.map((profile, i) => (
            <div className="flex min-w-0 gap-2" key={profile.id}>
              <Button
                variant={i === 0 ? 'default' : 'secondary'}
                className="h-auto min-h-11 min-w-0 flex-1 whitespace-normal [overflow-wrap:anywhere]"
                disabled={!ready || pending}
                onClick={() => void enter(profile)}
              >
                Continue as {guestLabel(profile, profiles)}
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-11"
                aria-label={`Rename ${guestLabel(profile, profiles)}`}
                title="Rename citizen"
                disabled={!ready || pending}
                onClick={() => {
                  setName(profile.name);
                  setForm(profile);
                }}
              >
                <Pencil />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            className="h-11"
            disabled={pending}
            onClick={() => {
              setName('');
              setForm('create');
            }}
          >
            <UserPlus /> Create a new citizen
          </Button>
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Keep watching
          </Button>
        </div>
      ) : (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void enter(rename ?? undefined);
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="citizen-name">Citizen name</Label>
            <Input
              id="citizen-name"
              name="nickname"
              autoComplete={profiles?.length ? 'off' : 'nickname'}
              placeholder="Your name"
              required
              autoFocus
              maxLength={24}
              value={name}
              disabled={pending}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              type="button"
              disabled={pending}
              onClick={() =>
                profiles?.length ? setForm('choose') : onOpenChange(false)
              }
            >
              {profiles?.length ? 'Back' : 'Keep watching'}
            </Button>
            <Button type="submit" disabled={!name.trim() || !ready || pending}>
              {pending
                ? 'Joining…'
                : rename
                  ? 'Rename and join'
                  : 'Enter the city ↗'}
            </Button>
          </DialogFooter>
        </form>
      )}
      {form !== 'choose' && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {guestTemporary
            ? 'Your name is public. This browser could not save your identity. You may lose access when you leave.'
            : nameOnly
              ? 'Your name is public. This browser remembers your citizens. Clearing site data removes your access to them.'
              : mode === 'live'
                ? 'Your citizen belongs to your signed-in account. Contributions are saved to the shared city.'
                : 'This local city and your name are saved in this browser.'}
        </p>
      )}
    </DialogContent>
  );
}
