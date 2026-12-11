# Fonctionnalités du front

Spécification validée avant le lot 1. Elle sert de base aux tests du domaine (`core`) et du front (lot 5).

## Principes généraux

- **Outil réutilisable** : n'importe qui peut déployer sa propre instance avec ses informations. Rien de personnel n'est écrit dans le code : profil, CV, critères et sources se configurent dans le front et sont stockés en base.
- **1 déploiement = 1 personne** : connexion simple (Supabase Auth), pas d'inscription publique. `user_id` + RLS sont conservés pour ne rien fermer.
- **Responsive complet** : tous les écrans sont utilisables sur téléphone.
- **Jamais d'envoi d'email** : uniquement des brouillons Gmail, et uniquement pour une « Cible validée ».

## Écrans

### 1. Tableau de bord (page d'accueil)

- Compteurs cliquables : offres à vérifier, éléments à relancer, brouillons en attente, candidatures par état, sources en erreur.
- Quelques statistiques, dont le taux de réponse.

### 2. Profil et assistant de premier démarrage

- Profil : plusieurs CV (PDF), compétences, années d'expérience, technos, rémunération visée (salaire / TJM), zones géographiques, télétravail.
- Assistant de premier démarrage :
  1. import des CV ;
  2. extraction des informations (par Claude via la file de génération, sinon saisie manuelle) ;
  3. formulaire de vérification et de correction ;
  4. puis critères et sources.

### 3. File de vérification

- **Carte d'une offre**, dans cet ordre :
  1. titre, entreprise, score ;
  2. lieu, télétravail, technos, contrat, rémunération ;
  3. date de publication.
- **Tri** : date de publication (plus récente d'abord), puis score, puis télétravail.
- **Actions** :
  - valider ;
  - rejeter **avec un motif** rapide (trop loin, stack, salaire, séniorité…) ;
  - **mettre de côté** jusqu'à une date choisie : l'offre sort de la file et y revient à cette date.

### 4. Fiche offre

- Tous les champs de l'offre, justification du score donnée par Claude.
- **Canaux** : une offre trouvée par plusieurs canaux reste **une seule offre**. La fiche liste chaque canal avec son lien et sa date de publication. La date la plus ancienne sert de référence.
- Contacts décisionnaires de l'entreprise.
- Choix du canal de candidature : classique, direct, ou les deux.
- **État de la candidature** (voir Pipeline).
- **Générer** une lettre de motivation **ou** un message, avec une limite de caractères facultative (ex. formulaire limité à 2 000 caractères).
- **CV** : le CV le plus adapté est proposé par défaut, modifiable.
- **Notes libres** (en bas de la fiche).

### 5. Offres rejetées

- Les offres rejetées ne sont **jamais supprimées** (simple statut) : elles servent au dédoublonnage, y compris quand la même offre réapparaît par un autre canal.
- Liste filtrable par type de rejet (automatique / manuel) et par motif.
- Possibilité de **repêcher** une offre (retour dans la file), utile pour repérer un critère trop strict.

### 6. Pipeline (kanban)

États de candidature, dans l'ordre :

À envoyer → Envoyée → Relancée → Entretien(s) en cours → Offre reçue → Acceptée / Refusée / Abandonnée

### 7. À relancer

- Délai de relance réglable (ex. 7 jours).
- Liste des candidatures et des contacts sans réponse après ce délai.
- Brouillon de relance générable.
- Pas d'email récapitulatif.

### 8. Contacts

- Pour chaque décisionnaire : nom, poste, email deviné + niveau de confiance, lien LinkedIn, source (traçabilité RGPD B2B).
- Valider ou rejeter une cible ; seule une « Cible validée » peut recevoir un brouillon.
- Plusieurs cibles par entreprise, avec un ordre de priorité (ex. CTO puis lead dev).
- Ajout et correction manuels.
- **Historique d'échanges** par contact :
  - réponses détectées automatiquement dans Gmail (lecture seule) et rattachées aux contacts et entreprises connus ;
  - saisie manuelle (appel, message LinkedIn…).

### 9. Critères

- Chaque critère est réglé **bloquant** (rejet automatique) ou **préférence** (pèse sur le score) : contrat, lieu, télétravail, rémunération minimale, mots-clés exclus, séniorité.
- Score minimum pour entrer dans la file de vérification.

### 10. Sources

- Activer / désactiver une source.
- Régler la fréquence de collecte et les mots-clés de chaque source.
- **Ajouter / modifier sans code** deux types de sources génériques :
  - **entreprise via son ATS public** (Lever, Greenhouse, Teamtailor, Welcome Kit…) ;
  - **expéditeur d'alertes Gmail**.
- Les jobboards restent des adaptateurs codés. Pages carrières libres et flux RSS : plus tard.
- **État par source** : dernière collecte, nombre d'offres nouvelles, voyant rouge en cas d'erreur ou de 0 offre plusieurs fois de suite.

## Textes générés (brouillons, lettres, messages, relances)

Deux voies, au choix :

- **modèle immédiat** : un modèle rempli dans le front, sans IA, copiable ;
- **version personnalisée par Claude** : la demande entre dans une file, traitée par `/brouillon` dans Claude Code (abonnement). Le front affiche ensuite « brouillon créé » avec le lien Gmail.

## Installation

- **README** pas à pas : fork du dépôt, création des comptes gratuits (Supabase, Vercel, Google OAuth).
- **Boutons « Deploy »** (Vercel, Supabase) dans le README.
- **Script `corepack pnpm setup`** : demande les clés, applique les migrations, configure les secrets GitHub.
- Puis l'**assistant de premier démarrage** dans le front.

## Hors périmètre pour l'instant

- Filtres dans la file de vérification (seul le tri est prévu).
- Thème, notifications push, email récapitulatif.
