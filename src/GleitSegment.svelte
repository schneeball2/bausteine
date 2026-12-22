<script lang="ts">
	// GleitSegment (aus Tricount/Quitt, seit 0.7.0): Umschalter mit gleitender Pille (federt zum
	// gewählten Teil) – als Reiter einer Seite (`rolle="tabs"`) oder als Auswahl in einem Formular
	// (`rolle="radio"`, `klein`). Pfeiltasten wechseln (Pos1/Ende springen), nur der gewählte Teil
	// ist per Tab erreichbar. `bind:wert` hält die Wahl, `onwechsel` meldet sie; mit `gefuehrt`
	// führt die App den Wert selbst (die Komponente ändert ihn nie, meldet nur). Alle Teile gleich
	// breit, nur CSS-Bewegung (--i, --n), kein Messen; ohne Bewegung (reduced-motion) springt sie.
	// Optik aus den Tokens der App (README): ohne Angabe genau wie in Tricount.
	let {
		punkte,
		wert = $bindable(),
		rolle = 'radio',
		klein = false,
		label,
		aus = false,
		gefuehrt = false,
		onwechsel,
		class: klasse = '',
		...rest
	}: {
		punkte: readonly { id: string; name: string }[];
		wert: string;
		/** tabs: Reiter einer Seite; radio: Auswahl im Formular; gruppe: Knöpfe mit `aria-pressed`
		 *  (role group, alle per Tab erreichbar – für Apps, die so prüfen; seit 0.7.0) */
		rolle?: 'tabs' | 'radio' | 'gruppe';
		klein?: boolean;
		/** Name der Gruppe für VoiceOver („Ansicht“, „Aufteilung“) */
		label: string;
		/** Alle Teile aus (z. B. solange etwas läuft); seit 0.7.0 */
		aus?: boolean;
		/** Die App führt `wert` selbst (ohne `bind:`): Tippen ruft nur `onwechsel`, die Pille bleibt,
		 *  bis die App den neuen Wert hereingibt – lehnt sie ab, bleibt alles stehen; seit 0.7.0 */
		gefuehrt?: boolean;
		onwechsel?: (id: string) => void;
		/** Klassen der Hülle (zu `gleit` dazu) */
		class?: string;
		/** Weitere Attribute an die Hülle (z. B. `data-ansehen`) */
		[attr: string]: unknown;
	} = $props();

	const gefunden = $derived(punkte.findIndex((p) => p.id === wert));
	const index = $derived(Math.max(0, gefunden));

	function waehlen(id: string) {
		if (aus || id === wert) return;
		if (!gefuehrt) wert = id;
		onwechsel?.(id);
	}

	function taste(e: KeyboardEvent) {
		if (aus) return;
		const n = punkte.length;
		const ziel =
			e.key === 'ArrowRight' || e.key === 'ArrowDown'
				? (index + 1) % n
				: e.key === 'ArrowLeft' || e.key === 'ArrowUp'
					? (index - 1 + n) % n
					: e.key === 'Home'
						? 0
						: e.key === 'End'
							? n - 1
							: -1;
		if (ziel < 0) return;
		e.preventDefault();
		const neu = punkte[ziel];
		waehlen(neu.id);
		(e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-id="${neu.id}"]`)?.focus();
	}
</script>

<div
	{...rest}
	class={['gleit', klasse]}
	class:klein
	role={rolle === 'tabs' ? 'tablist' : rolle === 'radio' ? 'radiogroup' : 'group'}
	aria-label={label}
	tabindex="-1"
	style:--n={punkte.length}
	style:--i={index}
	onkeydown={taste}
>
	<span class="pille-innen" aria-hidden="true"></span>
	{#each punkte as p (p.id)}
		<button
			type="button"
			data-id={p.id}
			role={rolle === 'tabs' ? 'tab' : rolle === 'radio' ? 'radio' : undefined}
			aria-selected={rolle === 'tabs' ? p.id === wert : undefined}
			aria-checked={rolle === 'radio' ? p.id === wert : undefined}
			aria-pressed={rolle === 'gruppe' ? p.id === wert : undefined}
			tabindex={rolle === 'gruppe' || p.id === wert || (gefunden < 0 && p === punkte[0]) ? 0 : -1}
			disabled={aus}
			class:an={p.id === wert}
			onclick={() => waehlen(p.id)}>{p.name}</button
		>
	{/each}
</div>

<style>
	.gleit {
		position: relative;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		padding: 4px;
		border-radius: var(--radius-rund, 999px);
		background: var(--segment-grund, var(--flaeche-2));
	}

	.gleit:focus {
		outline: none;
	}

	.pille-innen {
		position: absolute;
		top: 4px;
		bottom: 4px;
		left: 4px;
		width: calc((100% - 8px) / var(--n));
		border-radius: var(--radius-rund, 999px);
		background: var(--segment-an);
		box-shadow: var(--segment-schatten, 0 2px 10px rgb(var(--schatten-ton, 0 0 0) / 0.14));
		transform: translateX(calc(var(--i) * 100%));
		transition: transform var(--dauer-antwort, 0.15s) var(--feder, ease);
	}

	/* 36 px sichtbar, Tippziel 44 px (über den Rand der Leiste) */
	button::after {
		content: '';
		position: absolute;
		inset: -4px 0;
	}

	button {
		position: relative;
		z-index: 1;
		min-width: 0;
		min-height: 36px;
		padding: 0 6px;
		border: 0;
		border-radius: var(--radius-rund, 999px);
		background: none;
		font: inherit;
		font-size: var(--groesse-15, 15px);
		font-weight: var(--segment-gewicht, 600);
		letter-spacing: 0;
		text-transform: none;
		color: var(--text-2);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: pointer;
		touch-action: manipulation;
		transition: color var(--dauer-antwort, 0.15s);
	}

	button.an {
		color: var(--text);
		font-weight: var(--segment-gewicht-an, 700);
	}

	/* Klein (in Formularen): 38 px sichtbar, das Tippziel reicht bis an den Rand (44 px) */
	.klein {
		padding: 3px;
	}

	.klein .pille-innen {
		top: 3px;
		bottom: 3px;
		left: 3px;
		width: calc((100% - 6px) / var(--n));
	}

	.klein button {
		min-height: 38px;
		padding: 0 2px;
		font-size: var(--groesse-14, 14px);
	}

	.klein button::after {
		content: '';
		position: absolute;
		inset: -3px 0;
	}

	@media (prefers-reduced-motion: reduce) {
		.pille-innen,
		button {
			transition: none;
		}
	}
</style>
