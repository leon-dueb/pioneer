# Pioneer — Dev Quickstart

## Erstmaliges Setup

```bash
# 1. Projekt erstellen
npm create @electron-vite/create pioneer
cd pioneer

# 2. Setup-Dateien reinkopieren (aus ZIP)
#    - CLAUDE.md, CONTEXT.md, .gitignore → Projektroot
#    - docs/ → docs/
#    - .claude/ → .claude/
#    - .github/ → .github/

# 3. Git initialisieren
git init
git add .
git commit -m "T00: Project setup with specs and dev tooling"

# 4. Dependencies installieren (T01 macht das im Detail)
npm install
```

## Täglicher Workflow

### Normaler Task (Copilot in VS Code)

1. Öffne `docs/TASKS.md`, finde den nächsten offenen Task
2. Lies die Subtasks und relevante Docs
3. Arbeite in VS Code mit Copilot
4. Wenn fertig: teste, committe

```bash
git add .
git commit -m "T05: Preload bridge with typed API surface"
```

5. Hake den Task in TASKS.md ab: `[ ]` → `[x]`

### Kritischer Task (Claude Code mit Opus)

Für Steuerlogik, IPC-Architektur, QR-Rechnungen:

```bash
cd pioneer
claude
# In Claude Code:
> /implement T14
# Claude liest automatisch TASKS.md + relevante Docs
# Gibt Plan, wartet auf OK, implementiert, committed
```

Nach der Implementierung verifizieren:

```bash
> /verify T14
```

### Wann welches Tool?

| Task-Typ               | Tool                     | Warum                               |
| ---------------------- | ------------------------ | ----------------------------------- |
| UI-Komponenten (Vue)   | Copilot                  | Schnell, gut für Templates          |
| CRUD-Handler (IPC)     | Copilot                  | Repetitiv, Pattern klar             |
| Steuerlogik (Tabs 1-7) | Claude Code              | Komplex, braucht Domänenwissen      |
| QR-Rechnung            | Claude Code              | Library-spezifisch, SPS-Konformität |
| Abschreibungslogik     | Claude Code              | Finanzmathe, Edge Cases             |
| Styling / Layout       | Copilot                  | Tailwind-Autocomplete besser        |
| Bug-Fixing             | Copilot oder Claude Code | Je nach Komplexität                 |

## Kontext-Management

### Copilot

Copilot liest `.github/copilot-instructions.md` automatisch. Für zusätzlichen Kontext: öffne die relevante Datei aus `docs/` als Tab in VS Code — Copilot berücksichtigt offene Dateien.

### Claude Code

Claude Code liest `CLAUDE.md` bei jedem Sessionstart. Skills werden automatisch geladen wenn relevant. Für manuellen Kontext:

```bash
> @docs/FORMULAR14.md   # Datei explizit in Kontext laden
> /clear                 # Kontext leeren (nach langen Sessions)
```

## Tipps

- **Frische Sessions:** Starte für jeden Task eine neue Claude Code Session. Context-Rot ist das Hauptproblem bei langen Sessions.
- **Plan zuerst:** Lass Claude Code immer erst den Plan zeigen, bevor es code (`/implement` macht das automatisch).
- **TASKS.md aktuell halten:** Hake Tasks sofort ab. Das ist dein Fortschritts-Tracker.
- **Keine Abkürzungen bei Steuerlogik:** Immer über Claude Code (Opus) laufen lassen, nicht Copilot.
