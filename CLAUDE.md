# Application Support Manager

Outil personnel de suivi de candidatures (développeur : CDI, CDD, freelance) : collecte d'offres (jobboards non connectés, API publiques, alertes Gmail), pré-filtre sur titres, qualification et matching par Claude Code, recherche gratuite de décisionnaires, brouillons Gmail sur cible validée uniquement.

## Règles obligatoires
Lire et respecter **docs/RULES.md** avant toute modification. Résumé :
1. Tests d'abord (rouge → vert → refactor). Les tests sont soumis à l'utilisateur avant d'écrire le code.
2. Ne **jamais** modifier un test verrouillé (`tests.lock.json`) pour faire passer le code. En cas de doute sur un test : s'arrêter et demander.
3. Tests en anglais.
4. Noms de variables explicites ; pas de `data`, `tmp`, `res`, `i`…
5. Noms d'index explicites (`offerIndex`, `idx_<table>_<colonnes>`).
6. SOLID ; le domaine dépend d'interfaces, les adaptateurs sont injectés.
7. Code, identifiants et tests en anglais ; interface et docs en français.
8. Commits au format **Conventional Commits** (`feat(core): …`, `test(...)`, `chore(...)`), en anglais.

**Jamais d'envoi d'email** : uniquement des brouillons, et uniquement pour des contacts au statut « Cible validée ».
Jobboards : **jamais connecté** à un compte ; respecter robots.txt et des délais entre requêtes.

## Délégation aux sous-agents
Avant de déléguer, évaluer la complexité, le risque et l'impact d'une erreur, puis choisir le sous-agent le moins cher suffisant (`.claude/agents/`) :
- `quick-helper` (Haiku) : tâches simples et peu risquées (recherche dans le code, extraction de champs, mise en forme, lecture de fixtures).
- `implementer` (Sonnet) : implémenter du code pour faire passer des tests **déjà verrouillés**, écrire un parseur selon un test existant.
- Agent principal : architecture, écriture des tests, revue, arbitrages.

Un sous-agent ne modifie jamais un test.

## Commandes
- `corepack pnpm install` — installer (pnpm via corepack, rien en global)
- `corepack pnpm test` — tests (Vitest)
- `corepack pnpm lint` — ESLint (règles de nommage)
- `corepack pnpm typecheck` — TypeScript
- `corepack pnpm test-lock verify` — vérifie qu'aucun test verrouillé n'a changé
- `corepack pnpm test-lock lock <fichiers>` — verrouille des tests validés (après accord de l'utilisateur)

## Plan
Architecture et lots de livraison : voir `docs/PLAN.md`.
