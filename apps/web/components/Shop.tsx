'use client';

import Link from 'next/link';
import { useState } from 'react';
import { GOALS, KINDS, wornItem, type Item, type Kind } from '@bb/engine';
import { buy, equip } from '@/lib/auth';
import { KIND_NAMES, RARITY_NAMES, READY, hasSheet } from '@/lib/looks';
import { owns, useSaved } from '@/lib/profile';
import { Icon, SureButton } from './bits';
import { goalText } from './Goals';
import { Avatar, ItemArt, Soldier, Title, cardStyle } from './Look';
import { Banner, Coins, Nav, SignIn } from './Nav';

const tabs = KINDS.filter((k) => READY.some((i) => i.kind === k && i.price !== 0));

export function Shop() {
  const me = useSaved();
  const { wallet, color } = me;
  const [kind, setKind] = useState<Kind>('bomb');
  const [picked, setPicked] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = READY.filter((i) => i.kind === kind);
  const worn = wallet?.equipped ?? {};
  // Te lo pruebas antes de comprarlo
  const outfit = picked && picked.kind !== 'emote' ? { ...worn, [picked.kind]: picked.key } : worn;
  const wearing = (i: Item) => i.kind !== 'emote' && wornItem(worn, i.kind) === i;
  const run = async (action: Promise<string | null>) => {
    setBusy(true);
    setError(await action);
    setBusy(false);
  };

  return (
    <main className="hall">
      <Nav />
      <Banner title="Tienda" art={hasSheet('cartel-tienda') ? 'cartel-tienda' : null}>
        Todo se compra con las monedas que ganas jugando. Nada de esto da ventaja en la partida
      </Banner>

      <div className="shop">
        <section className="panel fitting" aria-label="Probador">
          <div className="mirror" style={cardStyle(wornItem(outfit, 'card'))}>
            <Avatar outfit={outfit} color={color} size={64} />
            <div>
              <strong>{me.name.trim() || 'Recluta'}</strong>
              <Title outfit={outfit} />
            </div>
          </div>
          <div className="scene">
            <Soldier color={color} skin={outfit.skin} cheer size={96} />
            <ItemArt item={wornItem(outfit, 'bomb')} color={color} size={64} />
            {picked?.kind === 'emote' ? <ItemArt item={picked} color={color} size={96} /> : <ItemArt item={wornItem(outfit, 'fire')} color={color} size={112} />}
          </div>
          <div className="deal">
            {picked ? (
              <>
                <p>
                  <strong>{picked.name}</strong> <small data-rarity={picked.rarity}>{RARITY_NAMES[picked.rarity]}</small>
                </p>
                <Deal item={picked} busy={busy} wearing={wearing(picked)} onBuy={() => run(buy(picked.id))} onEquip={() => run(equip(picked.id))} />
              </>
            ) : (
              <p className="hint">Toca un objeto para probártelo</p>
            )}
            {error && (
              <p className="note" role="alert">
                {error}
              </p>
            )}
          </div>
        </section>

        <section className="panel" aria-label="Catálogo">
          <div className="tabs" role="group" aria-label="Tipo de objeto">
            {tabs.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={k === kind}
                onClick={() => {
                  setKind(k);
                  setPicked(null);
                  setError(null);
                }}
              >
                {KIND_NAMES[k][0]}
              </button>
            ))}
          </div>
          <p className="hint">
            {KIND_NAMES[kind][1]} · tienes {items.filter((i) => owns(wallet, i)).length} de {items.length}
          </p>
          <ul className="goods" data-kind={kind}>
            {items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  aria-pressed={picked === i}
                  data-rarity={i.rarity}
                  onClick={() => {
                    setPicked(i);
                    setError(null);
                  }}
                >
                  <ItemArt item={i} color={color} outfit={worn} size={72} />
                  <strong>{i.name}</strong>
                  <span>
                    {wallet && wearing(i) ? (
                      'Puesto'
                    ) : owns(wallet, i) ? (
                      'Lo tienes'
                    ) : i.price === null ? (
                      <>
                        <Icon kind="lock" size={20} /> Reto
                      </>
                    ) : (
                      <>
                        <Icon kind="coin" size={20} /> {i.price}
                      </>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

function Deal({ item, busy, wearing, onBuy, onEquip }: { item: Item; busy: boolean; wearing: boolean; onBuy: () => void; onEquip: () => void }) {
  const { wallet } = useSaved();
  if (!wallet) return <SignIn>Entra para conseguirlo</SignIn>;
  if (owns(wallet, item)) {
    if (item.kind === 'emote') return <p className="hint">Ya es tuya: úsala en la partida con el botón del globo</p>;
    return (
      <button className="btn main" disabled={busy || wearing} onClick={onEquip}>
        {wearing ? 'Lo llevas puesto' : 'Ponérmelo'}
      </button>
    );
  }
  if (item.price === null) {
    const goal = GOALS.find((g) => g.items.includes(item.id))!;
    return (
      <Link className="btn" href="/retos">
        <Icon kind="lock" /> {goalText(goal)}
      </Link>
    );
  }
  const short = item.price - wallet.coins;
  if (short > 0) return <p className="hint">Te faltan {short.toLocaleString('es')} monedas: juega o cobra tus retos</p>;
  return (
    <SureButton key={item.id} className="btn main" label={`Comprar ${item.name} por ${item.price} monedas`} ask="¿Seguro? Toca otra vez" disabled={busy} onSure={onBuy}>
      Comprar <Coins value={item.price} />
    </SureButton>
  );
}
