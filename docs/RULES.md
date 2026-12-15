# Règles du projet (non négociables)

Ces règles s'appliquent à tout le monde : humain, agent principal et sous-agents.
Elles sont vérifiées automatiquement (voir « Garde-fous ») ; une règle violée bloque la CI.

## 1. Tests d'abord : rouge → vert → refactor
1. On écrit le test qui décrit le **comportement attendu** (pas l'implémentation).
2. On le lance et on le voit **échouer (rouge)** pour la bonne raison.
3. Les tests sont **soumis à validation** de l'utilisateur, puis **verrouillés** (`pnpm test-lock lock <fichiers>`).
4. On écrit le **minimum de code** pour les faire passer (**vert**).
5. On **refactorise** en gardant tous les tests verts.

Aucun code de production n'est écrit sans test qui échoue au préalable.

## 2. Un test validé ne se modifie pas
- Un test verrouillé ne doit **jamais** être modifié pour faire passer le code : c'est le code qui s'adapte au test.
- Il ne peut changer que si le **comportement attendu change**, avec l'**accord explicite de l'utilisateur**, qui est seul à pouvoir le déverrouiller (`pnpm test-lock unlock <fichier>`).
- Si un test semble faux, on s'arrête et on le signale à l'utilisateur au lieu de le contourner.

## 3. Tests en anglais
- `describe` / `it` décrivent un comportement observable, en anglais :
  `it("rejects an offer whose title contains an excluded keyword")`.
- Un test = un comportement. Structure Arrange / Act / Assert.
- Tous les tests sont rangés dans le dossier `tests/` à la racine, qui reprend l'arborescence du code testé :
  `packages/core/src/offers/offerDeduplicator.ts` → `tests/core/offers/offerDeduplicator.test.ts`,
  `tools/test-lock/src/lockRegistry.ts` → `tests/tools/test-lock/lockRegistry.test.ts`.

## 4. Noms de variables explicites
- Le nom dit **ce que la variable contient ou fait** : `qualifiedOffers`, `excludedKeywords`, `isRemoteFriendly`.
- Interdits : `data`, `tmp`, `temp`, `res`, `resp`, `ret`, `val`, `obj`, `arr`, `str`, `num`, `cb`, `err`, `idx`, `foo`, `bar`, `stuff`, `thing`, et tout identifiant de moins de 3 caractères (sauf `id`, `db`, `fs`, `os`).
- Booléens préfixés : `is`, `has`, `should`, `can`, `was`, `are`, `will`, `must`.
- Fonctions nommées par un verbe : `computeMatchScore`, `findDuplicateOffers`.

## 5. Noms d'index explicites
- **Indices de boucle** : `offerIndex`, `lineIndex` — jamais `i`, `j`, `k`.
- **Index de base de données** : `idx_<table>_<colonnes>` (ex. `idx_offers_dedup_hash`, `idx_contacts_company_id`) ; index uniques : `uq_<table>_<colonnes>`.
- **Contraintes** : clés étrangères `fk_<table>_<colonne>`, contraintes de vérification `ck_<table>_<objet>`.

## 5 bis. Listes fermées = tables de référence
- Toute valeur prise dans une liste fermée (statut d'offre, type de contrat, télétravail…) est stockée comme **code** (anglais) référençant une **table de référence** (`code` clé primaire, `label_fr` libellé affiché). Pas de `CHECK` sur une liste de valeurs, pas d'enum PostgreSQL.
- Les tables de référence sont remplies par les migrations.
- Une valeur qui combine plusieurs codes (« Freelance ou CDI/CDD ») n'est jamais un code : c'est plusieurs lignes dans une table de liaison (`offer_contract_types`).
- Des données distinctes restent dans des colonnes distinctes : un salaire annuel et un TJM ne partagent jamais une colonne.

## 6. SOLID
- **S** : une classe / un module = une responsabilité.
- **O** : on étend par ajout (nouvelle source = nouvelle classe implémentant `JobSource`), sans modifier le pipeline.
- **L** : toute implémentation d'une interface est substituable sans changer le comportement attendu par l'appelant.
- **I** : petites interfaces ciblées (`OfferRepository`, `Clock`…), pas d'interface fourre-tout.
- **D** : le domaine (`packages/core`) dépend d'interfaces ; les adaptateurs (Supabase, Playwright, Gmail, système de fichiers) sont injectés depuis un composition root.

## 7. Langue
- Code, identifiants, tests, messages de commit : **anglais**.
- Interface utilisateur et documentation projet : **français**.

## 8. Commits : Conventional Commits
Format : `<type>(<scope optionnel>): <description>`, en anglais, à l'impératif, sans majuscule ni point final.
- Types : `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `build`, `ci`, `perf`, `style`, `revert`.
- Scope = paquet ou outil concerné (`core`, `sources`, `db`, `worker`, `api`, `web`, `cli`, `test-lock`…).
- Rupture de compatibilité : `!` après le type/scope et pied de page `BREAKING CHANGE:`.
- Un commit = une intention ; les tests validés d'un lot peuvent être commités (`test(...)`) avant le code qui les fait passer.
- Exemples : `feat(sources): add France Travail job source`, `test(core): lock title prefilter behaviour`.

## Garde-fous automatiques
| Règle | Contrôle |
|---|---|
| 2 | `tests.lock.json` (hash des tests validés) + hook Claude Code `PreToolUse` qui refuse l'édition d'un test verrouillé + `pnpm test-lock verify` en CI |
| 4, 5 (code) | ESLint : `id-length`, `id-denylist`, `@typescript-eslint/naming-convention` |
| 5 (SQL) | Test de migration vérifiant le format des noms d'index (lot 1) |
| 1, 3 | Revue par l'agent principal avant verrouillage ; CI `pnpm test` |
