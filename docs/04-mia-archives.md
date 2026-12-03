# Bloc 4 — Mia conversationnelle, archives et PDF

**État :** Mia lexical intégré à main ; RAG hybride préparé sur branche, désactivé par défaut ; indexation et E2E authentifiés à confirmer.

## Fonctionnalités

### Première vérification guidée

Le cockpit propose le parcours « Faire ma première vérification » lorsqu’aucun
contrôle n’est encore enregistré. Il réutilise `/dashboard/check` et son
exécution `rules_only` existante : choix du contexte de publication, saisie ou
import `.txt` d’une légende limitée à 10 000 caractères, puis confirmation
explicite avant l’envoi à la route existante. Le contexte est pédagogique et
n’est pas transmis au moteur. Aucun exemple n’est inséré ni envoyé
automatiquement ; le brouillon reste en mémoire du formulaire et n’est pas
stocké dans le navigateur ou sur le serveur.

Le contrôle utilise uniquement les règles automatiques existantes et ne
consomme pas de quota de vérification IA. Les alertes et limites du résultat
SafePublish demeurent celles de `/dashboard/check` : aucun avis juridique,
certificat ou garantie contre une sanction. Les droits et quotas du compte
restent affichés dans Paramètres via la configuration serveur existante ; à
partir de 80 % d’une limite connue, un lien informatif mène aux tarifs. Si la
facturation n’est pas activée, le message ne promet ni achat ni déblocage.
La CI complète de la PR #175 est passée sur le SHA `8c86ae37b78334e29552c6279b9fe3859b2d3895`.
Workers Builds a terminé le preview de la branche, pas un déploiement production.
Les tests E2E utilisent des fixtures locales ; aucune base distante n’a été
migrée, aucun service externe appelé et aucune recette authentifiée distante réalisée.

### Programme créateur de 30 jours

La page privée `/dashboard/creator-challenge` propose 30 micro-missions
déterministes en quatre semaines : identité/niche, idées et scripts, publication
responsable, puis media kit et approche d'une marque. Les choix sont limités à
des catégories prédéfinies de niche, plateforme et objectif ; ils adaptent les
consignes sans générer ni publier de contenu. Des liens ouvrent Mia Creator,
Check en mode `rules_only` ou le parcours collaboration/media kit existant.
Mia Creator ne fait aucun appel tant que la personne n'ouvre pas cette page et
ne demande pas explicitement une génération.

La progression et ces choix sont stockés uniquement dans le `localStorage` du
navigateur sous une clé dérivée d'un hash de l'identifiant de compte. Le JSON
ne contient que l'état commencé, les jours cochés et les choix prédéfinis ; il
n'inclut ni texte libre, coordonnées, identifiant brut, traceur ni synchronisation
serveur. Le bouton de réinitialisation efface les données de ce compte sur cet
appareil. Le hash sert uniquement à isoler les comptes et ne permet pas de
récupérer directement l'identifiant. Si le stockage navigateur est désactivé,
le parcours reste utilisable pendant la session, sans promesse de sauvegarde.
Les missions ne garantissent ni abonnés, revenus, conformité juridique ou
résultat commercial.

Preuve QA locale du 15 novembre 2026 : `npm run test:e2e -- --project=chromium
tests/e2e/creator-challenge.spec.ts` passe (3/3) avec les acteurs synthétiques et
la fixture locale. Elle couvre les labels et annonces, le focus clavier visible,
320 px (et 360/390 px), l’état vide, la progression, le refus puis la
confirmation de réinitialisation, l’isolation de deux comptes et le refus
d’accès au stockage. `npm test -- tests/unit/creator-challenge.test.ts` passe
(4/4), ainsi que `npx eslint tests/e2e/creator-challenge.spec.ts
--max-warnings=0` et `npm run typecheck`. Ces résultats ne simulent ni appareil
physique ni staging ; aucune base distante ou service externe n’a été utilisé.

Mia : page /dashboard/mia avec dialogues privés, historique, suppression,
références juridiques consultées et contexte d'une vérification personnelle.
Les réponses ne remplacent jamais un avis juridique.

Mia Creator : page /dashboard/mia/creator pour débutants et Solo. Entrées
niche, plateforme (Instagram/TikTok/YouTube), objectif, sujet et partenariat
oui/non. Sortie structurée modifiable (accroches, script 30-60 s, légende, CTA)
et étape SafePublish guidée vers le contrôle existant `/dashboard/check`
(`rules_only` prérempli), sans nouveau moteur juridique ni second score.
La route `POST /api/mia/creator` applique auth, same-origin, rate limit, quota
`mia`, fail-closed (`OPENAI_PAUSED`, clé absente, quota atteint) et journalise
uniquement des métriques minimisées.

RAG documentaire v1 : cinq synthèses du seed, classement lexical côté serveur.
Les références affichées sont filtrées sur Legifrance et economie.gouv.fr.
**Vérification Supabase du 4 novembre 2026 : 0/5 embeddings.** Colonne vector(1536), index HNSW et fonction match_law_documents déjà présents et réutilisés. Le mode hybride ne sera actif qu'après indexation complète et autorisation explicite.

Quotas : Solo 20 messages/mois, Pro 300, Studio 1500, contrôlés
transactionnellement dans PostgreSQL. Quota remboursé si l'appel ou
la sauvegarde échoue. Maximum 40 messages par discussion.
La fonction SQL append_mia_exchange est réservée au service_role et
garantit un append atomique pour éviter les écrasements concurrents.

Archives : page /dashboard/archive, détail /dashboard/archive/[id],
et export privé /api/archive/[id]/pdf. Les URLs sont liées à l'utilisateur
authentifié et protégées par RLS. Le PDF contient original, texte accepté,
statut, score, anomalies et empreinte SHA-256 enregistrée. Il ne constitue
ni une signature électronique qualifiée ni un horodatage de confiance.

## Migrations et configuration

Migration 202611042001_mia_quota_and_append.sql appliquée à Supabase.
Les quatre variables Cloudflare existantes suffisent. Conserver la clé
Supabase administrative et la clé OpenAI uniquement comme secrets serveur.

## Vérifications

- TypeScript strict, ESLint, tests Vitest de recherche documentaire et PDF.
- Playwright invité : accès privé redirigé vers connexion et API 401.
- Playwright authentifié : opt-in avec E2E_TEST_EMAIL et E2E_TEST_PASSWORD
  (secrets de test hors GitHub). Aucun appel IA payant pendant le smoke.
- À confirmer sur le Worker : connexion, Mia avec source, historique,
  suppression, PDF et isolation entre deux comptes.

## Sujets ultérieurs

Indexer les cinq documents avec text-embedding-3-small et contrôler la
pertinence avant d'activer la recherche vectorielle/hybride. Compléter les
tests de médias, la vidéo isolée, Stripe (mode test), Resend, l'effacement
RGPD et la conformité avant commercialisation.

## Complément interne — collaborations commerciales et registre

Le code de `/dashboard/brand-deals` étend la table `brand_deals` existante :
création, lecture, modification et suppression des brouillons personnels,
recherche par marque, filtre brouillon/archivé, pagination de 20 lignes avec
décompte exact. Les écritures demandent une session et une origine identique.
Le serveur n'accepte aucun `user_id`, hash ou horodatage fourni par le client.
Les identifiants de vérifications sont saisis dans le formulaire et vérifiés
par la base ; 50 liens maximum, tous possédés par le même utilisateur.

L'archivage transactionnel verrouille la collaboration et les vérifications
liées. Une vérification liée doit être finalisée (`completed`, `accepted`,
`kept`) et posséder son empreinte. La marque, les dates, le chemin de contrat,
les liens et les textes sont copiés dans un snapshot `archive_payload` versionné.
PostgreSQL calcule le SHA-256 de son texte JSONB UTF-8 et enregistre l'heure UTC
interne. Un second appel conserve l'archive initiale. Toute modification d'une
ligne archivée ou de ses liens est refusée ; les RPC ne suppriment que des
brouillons. L'effacement administratif du compte reste un chantier RGPD séparé.

Les archives historiques utilisent le format canonique v1, un tableau JSON :
version, identifiant de
collaboration, propriétaire, marque, début, fin, chemin de contrat, création
UTC, archivage UTC, puis les vérifications triées par UUID. Chaque vérification
contient UUID, plateforme, statut, texte original, texte accepté, empreinte et
version du moteur. Le texte canonique utilise les espaces JSONB après les
virgules ; dates UTC au format milliseconde. Le snapshot couvre ces valeurs,
**pas les octets d'un contrat ou d'un média**. Aucun prestataire d'horodatage,
aucune signature électronique qualifiée et aucun certificat juridique ne sont
émis. Les archives historiques sans snapshot restent affichables et signalées.

La migration `20261115101752_creator_brand_deal_details.sql` ajoute à la table
existante `brand_deals` les détails structurés d'une proposition de créateur
(activité, plateforme, format, livrables, durée, budget déclaré, droits,
exclusivité et message éditable). Aucun second registre n'est créé. Les
nouvelles archives v2 incluent ces détails dans leur snapshot ; les v1 restent
valides. La route et le RPC existants conservent les contrôles de session,
d'origine et de propriété. Cette migration est versionnée dans Git mais n'est
pas une preuve d'application distante.

Le parcours « Ma première collaboration » fournit une checklist statique de
brief/contrat, sans interprétation automatique, appel IA, source juridique
inventée ni envoi de message. Le media kit est composé uniquement des valeurs
saisies et sélectionnées par le créateur, puis exporté par le générateur PDF
existant. Aucun chiffre d'audience, de portée, de performance, partenariat ou
attestation n'est généré. Les liens de kit doivent être HTTPS ; les coordonnées
et chaque rubrique peuvent être exclues du PDF.

Les routes `/api/brand-deals`, `/api/brand-deals/[id]`,
`/api/brand-deals/[id]/archive` et `/api/brand-deals/export` sont privées.
Le `POST` existant sur `/api/brand-deals/export` réauthentifie et vérifie
l'origine, limite le JSON du media kit à 16 Kio et génère le PDF sans conserver
les champs saisis. Le `GET` conserve les exports JSON/CSV/PDF historiques des
métadonnées du registre ; ils excluent `creator_details`.
Les exports JSON/CSV/PDF portent sur les métadonnées du registre filtré,
limité à 500 collaborations ; un résultat tronqué est refusé explicitement,
jamais présenté comme complet. Le CSV protège contre les formules de tableur.
Le JSON décrit ses limites ; les snapshots complets sont consultables
individuellement via le détail privé. Le PDF historique de vérification est
conservé. Aucun téléversement de contrat supplémentaire n'est implémenté : les
chemins éventuels sont contrôlés dans le bucket privé `deal-contracts` existant.

Les archives de vérifications ajoutent recherche dans le texte, plateforme,
statut et intervalle de dates UTC validé. Les filtres sont conservés dans les
liens de pagination ; les lectures incluent explicitement le propriétaire en
plus des RLS. Une erreur de lecture n'affiche pas un faux total zéro.

**Limites opérationnelles :** complément SQL à intégrer dans une migration
finale avant utilisation des collaborations ; aucune application distante ni
preuve E2E authentifiée fournie par ce chantier. Le test SQL
`tests/sql/collaborations_security.sql` est réservé à une base locale jetable et
annule sa transaction. Il a été exécuté hors ligne avec PostgreSQL WASM PGlite
et pgcrypto réel : les RPC, RLS, liens possédés, archivage idempotent, empreinte
canonique et immutabilité ont été vérifiés. Le bootstrap local simule uniquement
Auth/Storage et omet le champ/index vectoriel sans lien avec ce domaine.
Les tests Vitest couvrent validation, isolation des routes, CSRF, limites
honnêtes des exports, canonicalisation/empreinte et PDF ; ils ne prouvent pas
les garanties transactionnelles d'une base déployée. Les collaborations restent
personnelles (`user_id`) ; aucun partage Studio implicite n'est accordé.

## Garde-fou de pertinence documentaire

La sélection lexicale exclut désormais les articles sans aucun recoupement de mots-clés avec la question. Une question hors corpus produit une liste vide plutôt que des références arbitraires ; le prompt de Mia demande explicitement de reconnaître l'absence de sources. Test de non-pertinence ajouté. Cette protection ne remplace pas la validation E2E authentifiée ni l'indexation vectorielle, qui restent à faire avant de qualifier Mia de RAG hybride opérationnel.

## Lot de fiabilisation Mia hors ligne

- La récupération documentaire rejette les sources vides, les références malformées, les URL non HTTPS, les domaines non autorisés et les URL avec identifiants.
- Quand aucune synthèse pertinente n'est disponible, Mia renvoie une réponse prudente **sans appeler OpenAI**, sans citer d'article et avec consommation IA estimée à zéro. Les quotas applicatifs existants restent gérés par la route.
- Tests de validation documentaire et de question hors corpus ajoutés. Aucune indexation vectorielle ni changement de schéma SQL dans ce lot.
- L'indexation pgvector, les tests authentifiés sur Cloudflare et l'évaluation juridique restent à valider séparément.


## RAG hybride pgvector — raccordement sans doublons

La colonne `law_documents.embedding` (1536 dimensions), l'index HNSW, la RPC
`public.match_law_documents` (service_role uniquement) et le client existant
`generateLegalEmbedding` sont réutilisés. Aucune nouvelle table ou migration.

**Garde-fous et activation :**

- Lexical par défaut, aucune facturation nouvelle.
- Vectoriel seulement avec `MIA_VECTOR_SEARCH_ENABLED=true`,
  `OPENAI_EMBEDDINGS_ENABLED=true`, une clé OpenAI côté serveur et sans pause.
- Vérification systématique de l'indexation intégrale avec le bon modèle ;
  si index partiel, modèle divergent, lecture tronquée ou document non valide :
  retour lexical **avant tout appel d'embedding**.
- Pour le corpus intégral, appel d'embedding de la question, RPC pgvector
  avec seuil de similarité cosinus 0,78, classement hybride lexical/vectoriel,
  au plus quatre références officielles. Les références et URL sont
  recoupées avec les entrées validées, jamais acceptées aveuglément du RPC.
- En cas d'erreur vectorielle, retour lexical ; aucun contenu personnel
  n'est enregistré dans les logs.

**Indexation opérateur, hors Worker :**

1. Aperçu sans aucune requête payante :
   `node scripts/mia/index-law-vectors.mjs`
2. Après approbation explicite d'appels OpenAI facturés, fournir les secrets
   serveur `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_KEY` et
   `OPENAI_API_KEY`, puis exécuter :
   `MIA_INDEX_APPROVED=true OPENAI_EMBEDDINGS_ENABLED=true node scripts/mia/index-law-vectors.mjs --execute`
3. L'indexeur est idempotent, vérifie les URL officielles, traite au plus
   30 documents et refuse une lecture tronquée. Aucun secret n'est journalisé.
4. Vérifier la couverture réelle dans Supabase :
   `select count(*) as total, count(embedding) as indexed from public.law_documents;`
   Vérifier aussi le modèle et les réponses de `match_law_documents`, puis
   seulement activer les deux drapeaux côté Worker.

Chaque question vectorielle activée consomme des tokens embeddings, en plus
des tokens du chat ; aucun appel payant n'est effectué en CI. Les tests ajoutés
couvrent le classement, les faux positifs, la sécurité des URL, les sources
inconnues, la couverture partielle et l'aide CLI sans secrets. Les E2E authentifiés
et la validation de qualité métier en production restent à réaliser.


## Indexation one-shot depuis le Worker existant

La route `POST /api/internal/mia-index` réutilise les secrets serveur du Worker
et ne crée aucun doublon SQL. Elle exige un jeton Bearer d'au moins 32 caractères :
`MIA_INDEX_TOKEN` si configuré, sinon `MEDIA_RETENTION_TOKEN` déjà présent.
Le jeton n'est jamais retourné ni journalisé.

- `POST /api/internal/mia-index` : aperçu (dry-run) du nombre de vecteurs manquants.
- `POST /api/internal/mia-index?execute=true` : au plus cinq embeddings sur le
  corpus validé, uniquement avec `OPENAI_EMBEDDINGS_ENABLED=true` et une clé OpenAI
  valide ; aucune opération si `OPENAI_PAUSED=true`.
- Chaque ligne est écrite avec vérification du contenu initial ; l'indexation
  saute les documents déjà indexés. Le résultat indique la couverture 5/5,
  mais n'active jamais `MIA_VECTOR_SEARCH_ENABLED` automatiquement.
- Si les drapeaux d'embeddings sont désactivés côté Worker, l'exécution
  est refusée sans facturation. Le jeton ne doit jamais être mis dans une URL,
  une commande GitHub Actions ou un log. Utiliser une requête HTTPS
  authentifiée depuis un terminal privé.
- Une fois la couverture confirmée et les tests de pertinence validés,
  désactiver `OPENAI_EMBEDDINGS_ENABLED` si le vectoriel ne doit pas servir
  les requêtes utilisateurs, et retirer le jeton d'indexation dédié s'il a été créé.

La CI n'appelle pas cette route et n'exécute aucune requête OpenAI payante.

## Déploiement et indexation Mia sur Cloudflare

Le déploiement de MentionCheck est déjà géré par l'intégration GitHub
native de Cloudflare à chaque fusion sur `main`. Ne pas ajouter un
second workflow de déploiement GitHub Actions ni recopier les secrets
d'exécution Cloudflare dans GitHub.

L'endpoint `POST /api/internal/mia-index` est conservé sur le Worker.
Il exige un jeton opérateur côté Cloudflare (`MIA_INDEX_TOKEN` ou
`MEDIA_RETENTION_TOKEN`, 32 caractères minimum). L'appel sans paramètre
effectue un aperçu sans consommation OpenAI. `?execute=true` déclenche
une indexation idempotente de cinq documents uniquement si
`OPENAI_EMBEDDINGS_ENABLED=true`, `OPENAI_PAUSED` différent de
`true`, et les clés OpenAI et Supabase sont présentes côté Worker.

L'appel d'administration doit être effectué depuis un environnement
opérateur sécurisé, sans placer le jeton dans le dépôt, les logs ou
l'URL. Vérifier ensuite dans Supabase :
`SELECT COUNT(*) AS documents, COUNT(embedding) AS indexed FROM public.law_documents;`
Résultat attendu : 5 / 5. Ne pas activer
`MIA_VECTOR_SEARCH_ENABLED` avant validation des cinq vecteurs et
un test de pertinence du RAG.

## Administration Mia dans l'application

Dans Paramètres, la section « Administration Mia » n'est visible que si
l'utilisateur connecté figure dans la variable serveur `MIA_ADMIN_USER_IDS`
(liste d'UUID Supabase Auth séparés par des virgules). L'API
`/api/admin/mia-index` revalide l'identité via Supabase Auth côté serveur,
contrôle l'origine de la requête et exige une confirmation explicite avant
toute génération payante. Aucun rôle n'est déduit du plan d'abonnement.
L'API réutilise l'indexeur existant sans exposer le jeton interne au client.

À configurer une seule fois dans les variables du Worker Cloudflare :
`MIA_ADMIN_USER_IDS=<UUID Supabase Auth du propriétaire>` et
`OPENAI_EMBEDDINGS_ENABLED=true`. Conserver les secrets OpenAI,
Supabase et le jeton opérateur côté Worker. Sans configuration admin,
aucun utilisateur ne peut lancer l'indexation. L'opération reste
idempotente et limitée au corpus de cinq documents. Vérifier le résultat
dans Supabase et tester la pertinence avant d'activer la recherche vectorielle.

## Indexation automatique quotidienne (opt-in)

Le Worker indépendant `workers/media-retention` possède déjà un cron
`15 3 * * *` (03:15 UTC). Il peut également appeler
`POST /api/internal/mia-index?execute=true` chaque jour, **uniquement**
si `MIA_DAILY_INDEX_ENABLED=true` est configuré sur ce Worker.
Le secret `MIA_INDEX_TOKEN` doit être identique au jeton opérateur du
Worker principal. Ne pas mettre de jeton dans GitHub ni dans les logs.
L'activation requiert également `OPENAI_EMBEDDINGS_ENABLED=true` sur
le Worker principal et la validation préalable des cinq vecteurs.

La migration `20261104211500_mia_invalidate_changed_content.sql`
invalide un embedding si et seulement si `law_documents.content` change.
L'indexeur existant ignore les documents ayant déjà un vecteur valide :
pas de recalcul inutile pour un document inchangé. Le cron ne surveille
pas les publications externes de nouvelles lois ; cette veille est une
fonctionnalité distincte.

Ne pas activer le cron avant déploiement du Worker planifié et application
de la migration. Vérifier la CI, l'état 5/5 et les logs Cloudflare.

## Interface de conversation Mia

L'interface présente désormais les messages sous forme de bulles différenciées, un avatar Mia, une saisie compacte, des suggestions de questions et un historique accessible. Sur mobile, les bulles s'adaptent à la largeur et les liens juridiques longs ne provoquent pas de débordement. L'accueil utilise le prénom public Supabase si disponible, sinon le préfixe de l'email, après validation stricte de la longueur et des caractères. Cette personnalisation est purement visuelle : ni le prompt, ni les sources, ni les quotas ne sont modifiés. Ne jamais exposer d'email complet dans le message de bienvenue.

## Extension du corpus — préparation

La lecture lexicale est paginée par 30 entrées, bornée à 1 000 références, avec contrôle du total pendant la lecture. Un corpus dépassant cette limite échoue explicitement, sans prétendre avoir parcouru toutes les sources. Le chemin vectoriel reste conservateur : au-delà de 30 références il est désactivé jusqu'à la mise en place d'une recherche RPC paginée côté PostgreSQL et d'une validation de la couverture des embeddings. Aucun document supplémentaire n'est importé automatiquement par ce lot ; ne pas confondre capacité de lecture et couverture juridique. L'import de textes officiels, leurs versions, l'indexation incrémentale et le contrôle de pertinence restent à réaliser avant activation d'un grand corpus en production.

## Collecte documentaire automatisable (phase de découverte)

Commande opt-in : `MIA_OFFICIAL_SITEMAPS=https://www.legifrance.gouv.fr/sitemap.xml npm run mia:discover` (l'URL doit être vérifiée auprès de l'éditeur avant usage). Les flux autorisés sont limités aux hôtes officiels actuellement approuvés (`www.legifrance.gouv.fr`, `www.economie.gouv.fr`), HTTPS, sans redirection, sans entité XML et avec limites de taille, durée et nombre. Le collecteur produit un fichier local `mia-candidates.pending-review.json` (à ne pas committer) avec URL, domaine, empreinte, statut `pending_review` et `verification_status=not_verified`. Il ne récupère pas le corps des textes, ne les résume pas et ne les insère pas dans Supabase : une validation éditoriale des versions, dates, droits de réutilisation et références reste indispensable. L'exécution planifiée sur Cloudflare, la récupération de contenu et la publication dans le corpus ne sont pas activées. Tests sans réseau : `node --test scripts/mia/collect-official.test.mjs`.

## Phase 2 : revue des pages officielles (non publiée)

Après `npm run mia:discover`, exécuter `npm run mia:review` pour produire `mia-review.pending-approval.json`. Chaque page HTML HTTPS d'un hôte approuvé est récupérée sans redirection, avec délai de 10 s, limite de 300 Ko et 20 pages par exécution. L'aperçu textuel est volontairement limité et n'est **pas** un texte juridique canonique : ne pas l'utiliser comme source Mia. La sortie contient titre, aperçu, empreinte, statut de revue et `verification_status=not_verified` tant qu'une relecture juridique humaine n'a pas confirmé la version/date/provenance. Les erreurs restent isolées par page. Aucun accès à Supabase ni à OpenAI, aucune activation cron. La prochaine étape consiste à intégrer les API officielles et un circuit d'approbation avec version, dates, licences et journal d'audit. Tests : `node --test scripts/mia/*.test.mjs`.

## Phase 3 : approbation éditoriale explicite (non publiée)

Après `npm run mia:review`, un relecteur vérifie dans la source officielle les références, la date d'effet, le contexte et la synthèse juridique. Il crée localement `mia-approvals.local.json` contenant une liste `approvals` avec `url`, `contentSha256` (empreinte de la prévisualisation précédente), `articleRef`, `content` (synthèse rédigée et vérifiée, **jamais automatiquement extraite de la prévisualisation**), `effectiveOn` (date au format YYYY-MM-DD), `reviewer` et `reviewedAt` (date ISO 8601). Exécuter `npm run mia:approve` pour construire `mia-approved-manifest.local.json` sans réseau, OpenAI ni écriture Supabase. Le générateur rejette les sources inconnues, les empreintes divergentes, les références répétées et les validations incomplètes ; il conserve deux empreintes, un identifiant de relecteur et les dates pour un futur audit. Les fichiers intermédiaires sont ignorés par Git. La mise en production, l'import en base et le déplafonnement de l'indexeur à cinq références demandent encore un chantier séparé. Tests : `node --test scripts/mia/*.test.mjs`.

## Phase 4 : plan d'import en lecture seule

`scripts/mia/plan-approved-import.mjs` compare un manifeste approuvé à un instantané explicite de `law_documents` fourni par l'opérateur. `planApprovedImport(manifest, existing)` produit uniquement un diff `insert`, `update`, `unchanged`, avec indication des embeddings nécessaires. Les références inchangées ne doivent jamais être réindexées. La source URL d'une référence existante est immuable ; une divergence exige une revue manuelle. Le plan refuse aussi une régression de version (`effective_on` plus ancienne qu'en base) pour une référence déjà existante. Plusieurs `article_ref` peuvent partager la même `source_url` officielle (cas réel du corpus initial) ; l'unicité porte sur `article_ref`. La validation limite volontairement les sources à Légifrance et economie.gouv.fr, comme `validatedLawSource` dans Mia. Aucun accès à Supabase, aucune migration ni écriture distante dans cette phase. L'indexeur reste borné à cinq embeddings par lot explicite ; la lecture lexicale reste bornée à 1 000 sources. Tests : `node --test scripts/mia/*.test.mjs`.

## Brouillons Mia par discussion — correctif du 9 novembre 2026

- L'éditeur garde un brouillon **par conversation** et un brouillon distinct pour la nouvelle discussion, dans la mémoire du composant uniquement. Le passage d'un fil à un autre ne propose plus le texte du mauvais fil. Aucun brouillon n'est enregistré côté serveur, conservé après rechargement ou transmis à un fournisseur.
- En cas d'échec d'envoi, le brouillon reste disponible dans son fil ; supprimer une conversation efface aussi son brouillon local. Les questions suggérées replacent le focus dans la saisie pour une navigation clavier fluide.
- Le défilement automatique suit les messages dans le panneau de discussion, sans forcer le déplacement de la page. Deux scénarios Playwright hors ligne ont été ajoutés à `tests/e2e/check-chat-offline.spec.ts` ; aucun appel IA, migration, quota ou déploiement n'est modifié.
- Les scénarios testent uniquement l'interface avec la fixture locale. Ils ne prouvent pas une session distante ni une réponse OpenAI en production.
