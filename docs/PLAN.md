# Plan — Application de suivi de candidatures (MVP)

## Contexte

Outil personnel (accessible PC + mobile, partageable plus tard) pour une recherche d'emploi de **développeur** (CDI, CDD, freelance) :

1. **recherche automatique** sur les jobboards (mode non connecté) + API publiques + alertes Gmail,
2. pré-filtre gratuit sur les titres, puis qualification (champs + score de matching) par **Claude Code** (abonnement, pas d'API payante),
3. recherche **gratuite** de décisionnaires pour une prospection directe (contourner ATS) en parallèle de la candidature classique,
4. **brouillons Gmail uniquement sur cible validée** — jamais d'envoi automatique,
5. **front sur mesure** pour vérifier/valider facilement (détail : `docs/FRONT.md`),
6. **réutilisable** : n'importe qui peut déployer sa propre instance (1 déploiement = 1 personne) ; rien de personnel dans le code, tout se configure dans le front ; README + installation simple.

## Décisions validées

| Sujet          | Choix                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Langage        | **TypeScript partout** (perf .NET supérieure mais non pertinente : charge I/O + navigateur)                                      |
| Front          | **React + Vite** (pas Next : pas de SEO/SSR utile) sur Vercel                                                                    |
| API            | **Hono** (léger, natif sur Vercel Functions), composition root explicite pour l'injection de dépendances                         |
| Base / Auth    | **Supabase** gratuit (PostgreSQL + Auth), ORM **Drizzle** + migrations ; mono-utilisateur (1 déploiement = 1 personne, pas de `user_id`) ; RLS activée sans règle sur chaque table (bloque l'API publique Supabase), accès uniquement via l'API Hono |
| Recherche auto | **Crawlee + Playwright**, exécuté par **GitHub Actions** cron (2–4 h), conteneur Docker (portable VPS)                           |
| IA             | Pré-filtre par règles (gratuit) → Claude Code uniquement sur la file filtrée                                                     |
| Contacts       | Sources gratuites uniquement                                                                                                     |
| Hébergement    | 0 € (Vercel Hobby + Supabase free + GitHub Actions) ; l'activité cron empêche la pause Supabase (à confirmer dans la doc)        |
| Notion         | Non utilisé au MVP                                                                                                               |

## Méthodologie (impérative)

- **TDD rouge → vert → refactor** : pour chaque comportement, on écrit d'abord le test qui décrit le comportement attendu, on le voit échouer, puis on code jusqu'à ce qu'il passe.
- **Un test validé n'est jamais modifié pour faire passer le code.** Il ne change que si le comportement attendu change, avec ton accord explicite.
- Les tests sont proposés et validés **avant** l'implémentation de chaque lot.
- Scrapers et parsers testés sur des **fixtures HTML/mails enregistrées** (pas de réseau en test unitaire) ; Vitest ; tests d'intégration DB sur Postgres local (Docker).
- **SOLID** :
  - **S** : une responsabilité par classe (source, parseur, normaliseur, déduplicateur, pré-filtre, scoreur, dépôt).
  - **O** : nouvelle source = nouvelle classe implémentant `JobSource`, sans toucher au pipeline.
  - **L** : toutes les sources sont interchangeables via le même contrat.
  - **I** : petites interfaces (`JobSource`, `OfferRepository`, `ContactRepository`, `ContactFinder`, `Clock`…).
  - **D** : le domaine dépend d'interfaces ; adaptateurs (Supabase, Playwright, Gmail) injectés dans le composition root.

## Fichier de règles (créé au lot 1, avant tout code)

`CLAUDE.md` (chargé automatiquement par Claude Code et tous les sous-agents) + `docs/RULES.md` détaillé. Règles non négociables :

1. **Tests d'abord** : rouge → vert → refactor. Aucun code de production sans test qui échoue au préalable.
2. **Un test validé ne se modifie pas** pour faire passer le code (seulement si le comportement attendu change, avec accord explicite de l'utilisateur).
3. **Tests en anglais** : noms de `describe`/`it` décrivant le comportement (`it("rejects an offer whose title contains an excluded keyword")`).
4. **Noms de variables explicites** : le nom dit ce que la variable contient/fait (`qualifiedOffers`, `isRemoteFriendly`) — pas de `data`, `tmp`, `res`, `x`.
5. **Noms d'index explicites** : indices de boucle (`offerIndex`, pas `i`) et index de base de données (`idx_offers_dedup_hash`, `idx_contacts_company_id`).
6. **SOLID** (cf. ci-dessous). Code et identifiants en anglais ; interface utilisateur en français.

Garde-fous automatiques (les règles ne reposent pas que sur la bonne volonté) :

- **ESLint** : `@typescript-eslint/naming-convention`, `id-length` (min 3, sans exception pour `i`/`j`), `id-denylist` (`data`, `tmp`, `res`, `val`…).
- **Verrou des tests** : `tests.lock.json` contient le hash des fichiers de test validés ; un check CI + un hook Claude Code `PreToolUse` refusent toute modification d'un test verrouillé (déverrouillage uniquement par toi).
- **Hook de nommage SQL** : un test de migration vérifie que chaque index respecte `idx_<table>_<colonnes>`.

## Délégation aux sous-agents (coût / importance)

Sous-agents définis dans `.claude/agents/*.md` avec le champ `model` ; l'agent principal évalue chaque tâche (complexité, risque, impact d'une erreur) et délègue au modèle le moins cher suffisant :
| Niveau | Modèle | Exemples |
|---|---|---|
| Simple, peu risqué | **Haiku** | pré-tri d'offres ambiguës, extraction de champs depuis une annonce, recherche de page équipe, mise en forme, lecture de fixtures |
| Intermédiaire | **Sonnet** | score de matching + justification, rédaction de brouillons, écriture d'un parseur de source selon un test existant |
| Critique / conception | **Opus** (agent principal) | architecture, définition des tests (contrat de comportement), revue de code, arbitrages |

- Les tests sont toujours écrits/validés par l'agent principal ; un sous-agent implémente sans pouvoir modifier les tests (hook de verrou).
- Les skills `/qualifier`, `/contacts`, `/brouillon` répartissent le travail par lot : extraction (Haiku) → scoring (Sonnet) → seules les offres ≥ seuil passent à la recherche de contacts.

## Architecture

```
GitHub Actions (cron) ──> apps/worker (Crawlee/Playwright, Docker)
   sources: API (France Travail, Adzuna, Remote OK) | scraping non connecté (WTTJ, APEC, Free-Work, Hellowork,
            LinkedIn guest*, Indeed*) | Gmail alertes (OAuth lecture seule)
   → normalisation → dédup → pré-filtre titres → Supabase (offers: "À qualifier" / "Rejetée auto")
Claude Code (abonnement) ──> skills /qualifier, /contacts, /brouillon via CLI du repo (pnpm cli …) + Gmail create_draft
apps/web (React, Vercel) ──> apps/api (Hono, Vercel) ──> Supabase
```

\* LinkedIn/Indeed : pages publiques uniquement, sans authentification, faible fréquence, source désactivable. Si bloqué en non connecté → source abandonnée (les alertes mail restent un complément). Respect robots.txt / délais entre requêtes pour toutes les sources.

### Monorepo (pnpm workspaces)

```
packages/core      domaine pur : JobOffer, Company, Contact, Criteria, Dedup, TitlePrefilter, MatchScore ; ports (interfaces)
packages/sources   adaptateurs JobSource (1 fichier/source) + parseurs d'alertes Gmail (1/expéditeur) + fixtures
packages/db        schéma Drizzle, migrations, implémentations des repositories
apps/worker        pipeline de collecte (composition root), Dockerfile
apps/api           Hono : offres, contacts, critères, actions de statut, runs
apps/web           React + Vite : écrans ci-dessous
apps/cli           commandes utilisées par les skills Claude Code (lire file, écrire qualification/contacts)
.claude/skills/    qualifier/, contacts/, brouillon/
.github/workflows/ collect.yml (cron), ci.yml (lint + tests)
```

### Modèle de données (Supabase)

- `offers` : titre, entreprise, lieu, télétravail, technos[], salaire annuel brut (`yearly_salary_min`/`max`) et TJM (`daily_rate_min`/`max`) séparés et facultatifs (une offre peut avoir les deux ; salaire mensuel converti × 12), `compensation_raw_text` (texte d'origine), score_titre, score_matching, justification, hash, `first_published_at`, statut (FK `offer_statuses`), `rejection_reason`, `snoozed_until`. **Jamais supprimées** (dédoublonnage).
- Tables de référence (code + `label_fr`, remplies par migration) : `offer_statuses` (à qualifier, à vérifier, validée, rejetée auto, rejetée manuelle, de côté), `contract_types` (CDI, CDD, Freelance).
- `offer_contract_types` : contrats proposés par une offre (plusieurs possibles : « Freelance ou CDI » = 2 lignes) ; `idx_offer_contract_types_contract_type_code`.
- Critère rémunération : seul un minimum (salaire annuel, TJM) ; une offre le remplit si la borne haute d'une de ses rémunérations l'atteint (égalité comprise).
- `offer_sources` : un canal par ligne (offer_id, source, url, published_at) ; `idx_offer_sources_offer_id`.
- `applications` : état du pipeline, CV utilisé, canal (classique / direct / les deux), notes, dates (envoi, relance).
- `profile`, `resumes` (CV) · `companies` (nom, SIREN, site, taille).
- `contacts` : nom, poste, email, confiance, linkedin_url, source, statut, ordre de priorité.
- `interactions` : candidature, message, relance, réponse ; origine (Gmail / manuel).
- `criteria` : `mode` bloquant / préférence ; `min_score`.
- `sources` : type (adaptateur / ATS / alerte Gmail), actif, fréquence, mots-clés, config · `source_runs` (journal de collecte, erreurs).
- `generation_requests` : file pour Claude (brouillon, lettre, message, relance, extraction de CV ; limite de caractères ; statut ; lien du résultat).

### Écrans du front

Spécification complète : **`docs/FRONT.md`**. Responsive complet (tous les écrans sur téléphone).

1. **Tableau de bord** (accueil) · 2. **Profil** + assistant de premier démarrage · 3. **File de vérification** · 4. **Fiche offre** · 5. **Rejetées** · 6. **Pipeline** · 7. **À relancer** · 8. **Contacts** · 9. **Critères** · 10. **Sources**.

### Contacts gratuits

API Recherche d'entreprises (data.gouv, dirigeants) · page équipe du site · Hunter (quota gratuit) pour le format d'email · email deviné avec niveau de confiance · lien de recherche LinkedIn (consultation manuelle). Source tracée (RGPD B2B).

## Lots de livraison (chacun : tests validés → code → vert)

**Priorités revues le 28/12/2026** : le MVP n'utilise **aucune clé d'API externe hormis Supabase et Vercel**, et il tourne sur Vercel. Les intégrations qui demandent une autre clé ou un autre compte sont reportées après le MVP.

Lots terminés :

0. Règles & outillage : `git init -b main` (crée le dépôt, branche `main`), pnpm via `corepack pnpm` (rien d'installé globalement), `CLAUDE.md`, `docs/RULES.md`, ESLint (nommage), verrou des tests (hook + CI), sous-agents `.claude/agents/`. Les tests de l'outil de verrou sont écrits en premier et soumis à ta validation avant d'écrire son code.
1. Socle : monorepo, CI, Drizzle, domaine `core` (dédup, pré-filtre, critères), pipeline de collecte et journal `source_runs`.

MVP, dans l'ordre :

2. Worker (`apps/worker`, composition root, `--dry-run`) + paquet `packages/sources` (client HTTP injecté, délais, robots.txt) + adaptateur **Remote OK**.
3. Mise en place **Supabase** (migrations, RLS) + cron GitHub Actions `collect.yml` vers Supabase.
4. Domaine : table `sources`, critères en base, score par règles, actions sur une offre (valider, rejeter avec motif, mettre de côté, repêcher).
5. API Hono + front React sur **Vercel** avec **Supabase Auth** : d'abord la file de vérification et les sources.
6. Sources ATS publiques (Lever, Greenhouse…) + scraping non connecté (WTTJ, APEC, Free-Work, Hellowork), puis essai LinkedIn/Indeed.
7. Reste du domaine et du front : candidatures et pipeline, à relancer, profil et CV, entreprises et contacts saisis à la main, file `generation_requests`, modèles de texte immédiats, tableau de bord, fiche offre, rejetées, critères.
8. Claude Code (abonnement) : CLI `apps/cli`, skills `/qualifier` et `/contacts` (API Recherche d'entreprises, page équipe, email deviné, lien LinkedIn).

Après le MVP (clé ou compte externe requis) :

- Sources API France Travail (accès à demander) et Adzuna (clé développeur).
- Gmail : alertes (OAuth lecture seule, parseurs par expéditeur), brouillons `/brouillon`, détection des réponses.
- Hunter (format d'email).
- Distribution : README d'installation pas à pas, boutons « Deploy » (Vercel, Supabase), script `corepack pnpm setup` (clés, migrations, secrets GitHub).

## Vérification

- `pnpm test` vert sur tout le monorepo (CI GitHub Actions).
- Garde-fous : tenter de modifier un test verrouillé → refus du hook et échec CI ; une variable `i` ou `data` → échec ESLint ; un index SQL mal nommé → échec du test de migration.
- Worker en `--dry-run` local puis réel : offres en base, aucun doublon sur 2 exécutions, `source_runs` renseigné.
- Déclenchement manuel du workflow cron → nouvelles offres visibles dans le front (PC + mobile).
- `/qualifier` sur 3–5 offres, `/contacts` sur 1 entreprise, `/brouillon` sur 1 contact validé → brouillon visible dans Gmail, rien envoyé.
