# Journal des modifications

Toutes les évolutions notables de See The Future sont consignées ici.
Le format suit librement [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/)
et le versionnage sémantique.

## [Non publié] — 3.0.0

### Ajouté

- **Installeurs, phase 25** : `.exe` (Windows), `.dmg` (Mac Apple Silicon) et `.deb` (Ubuntu,
  Debian) avec le moteur embarqué, sans Python à installer. Version bêta non signée, avec
  empreinte SHA-256 ([aide à l'installation](docs/installation.md), ADR 0030). La commande
  `self-test` vérifie une application installée.
- README en anglais par défaut, complété ; la version française est dans `README.fr.md`.
- **Export PowerPoint, phase 17** : pitch de dix diapositives au plus depuis l'écran Résultats,
  `export_report` ou `see export --format pptx`. Graphiques natifs et modifiables, notes de
  l'orateur, diapositive omise si la donnée manque. Protocole `1.34.0`.
- **Export Excel, phase 16** : classeur `.xlsx` depuis l'écran Résultats, `export_report` ou
  `see export --format xlsx` : résumé, hypothèses, trésorerie mois par mois, événements et
  provenance. Chiffres du moteur sans arrondi, aucune formule (ADR 0029). Protocole `1.33.0`.
- Corrigé : après une modification des hypothèses, le dossier (Markdown et PDF) affichait les
  nouvelles à côté des anciens résultats. Elles sont maintenant omises, avec une explication.
- Corrigé : l'export du dossier échouait pour un run lancé depuis l'application, dont le
  détail est gardé en base et non dans un fichier.
- Corrigé : la langue choisie est renvoyée au moteur local jusqu'à confirmation.
- **Acteurs simulés, phase 15** : un agent connecté peut jouer un client, un banquier et un
  concurrent (`propose_opinions`, `see role client|banker|competitor`). Vous validez les avis ;
  ils sont étiquetés « simulé » dans l'écran Résultats et le dossier, et ne changent aucune
  hypothèse. Un chiffre absent du run cité fait refuser l'avis. Migration `0009`, protocole
  `1.32.0`.
- **Remarques des essais, phase 24** : sans pays connu, aucune valeur de référence d'un autre
  pays n'est proposée, et l'écran Hypothèses le dit ; les agents MCP lancés avec un
  environnement réduit trouvent l'application sous Linux ; la valeur d'une hypothèse reste
  dans sa colonne dans un cockpit étroit. Nouveau contrôle `npm run layout:check` avec des
  textes 40 % plus longs. Protocole `1.31.0`.
- **Modèle « production et restauration », phase 23** : activité qui transforme des
  matières (café, food truck, atelier), limitée par la demande, la capacité et, au
  besoin, les matières disponibles, pertes comprises.
- **Emprunt et délais de paiement**, facultatifs, pour tous les modèles : emprunt à
  mensualités constantes, ventes payées en retard, ventes jamais payées et délai accordé
  par les fournisseurs. Résultats et dossier montrent l'emprunt restant dû, les ventes
  pas encore encaissées et les achats pas encore payés, et signalent un projet rentable
  mais à court d'argent. Nouvel exemple : un atelier de biscuits à Berlin. Moteur
  `0.7.0`, protocole `1.30.0`.
- Corrigé : les longs libellés restent dans le graphique de sensibilité, et une option déjà
  enregistrée reste visible dans l'écran Hypothèses.
- **Cinq langues, phase 22 (premier lot)** : anglais, espagnol, français, allemand et
  portugais du Brésil, hors ligne, au choix dans les Réglages. Écrans, dossier Markdown et
  PDF, provenance, explication et réponses de l'IA suivent la langue ; nombres et dates
  aussi, sans changer une valeur. Les traductions restent en « bêta » jusqu'à leur
  relecture. Protocole `1.29.0`.
- **Cinq langues, phase 22 (deuxième lot)** : projets d'exemple importés dans la langue
  choisie, fenêtres de validation et noms d'outils traduits dans l'application. Pour les
  agents, tout est en anglais, quelle que soit la langue : outils MCP, commande `see`,
  Skill et paquet `.mcpb`. README et guide utilisateur disponibles en anglais.
- Le dossier affiche les libellés des hypothèses et des événements au lieu de leurs clés.
- Corrigé : la sensibilité du cockpit affiche des pourcentages, plus des montants.
- **Modèle « abonnement », phase 21** : activité dont les clients paient chaque mois
  (logiciel en ligne, salle de sport, newsletter), avec départs, coût d'acquisition et
  nombre maximal de clients facultatif. Clients actifs et revenu mensuel récurrent en
  P10/P50/P90, durée moyenne d'un abonnement et remboursement de l'acquisition. Une
  alerte signale un taux de départ qui ressemble à un taux annuel. Nouvel exemple
  « Logiciel de réservation — Austin ». Moteur `0.6.0`, protocole `1.28.0`.
- Corrigé : le rapport numérote les mois jusqu'à la fin de l'horizon.
- **Choix du modèle, phase 20** : l'IA propose le modèle de calcul adapté et dit
  pourquoi ; trois questions suffisent sans IA. L'utilisateur peut choisir un autre
  modèle dans la fenêtre de validation ou l'écran Hypothèses ; en changer crée une
  branche et garde le scénario d'origine (ADR 0027). Protocole `1.27.0`.
- Corrigé : une hypothèse certaine n'apparaît plus comme levier de la sensibilité ;
  contribution affichée en pourcentage ; mois numérotés jusqu'à la fin de l'horizon.
- **Modèle « service », phase 19** : activité qui vend des prestations, limitée par sa
  capacité, avec taux d'occupation et demande refusée. Deux options pour tous les
  modèles : investissement de départ et démarrage progressif. Nouvel exemple « Salon de
  coiffure — Toronto ». Moteur `0.5.0`, protocole `1.26.0`.
- Comparer deux runs de modèles différents affiche un avertissement ; un agent externe
  reçoit le motif d'un calcul refusé au lieu d'une « erreur interne ».
- **Moteur multi-modèles, phase 18** : un modèle de calcul déclare ses hypothèses, ses
  événements et ses métriques ; les écrans, le rapport et les outils des agents lisent
  cette déclaration (ADR 0026). Protocole `1.25.0`.
- **Devise du projet** : choisie à la création, selon la région du système ; « FCFA »
  n'est plus écrit en dur. Les hypothèses requises ne sont plus préremplies.
- **Agents externes, phase 14** : la fenêtre de validation propose « Autoriser ce
  parcours pendant 1 h ». L'accord vaut pour une connexion et un projet, 1 heure et
  20 propositions au plus, avec un bandeau et un bouton « Arrêter » ; création de
  projet, export et brief déjà validé restent validés un par un (ADR 0024).
  Protocole `1.24.0`.
- **Agents externes, phase 13** : un agent peut jouer l'interviewer, le modélisateur et le
  narrateur avec les consignes de l'application, sans clé API (prompts MCP,
  `get_role_guide`, `see role`). Protocole `1.23.0`.
- **Agents externes, phase 12** : un agent peut proposer les premières hypothèses d'un
  projet vide (`propose_hypotheses` avec `model`) après avoir lu les modèles de calcul
  (`list_models`, `see models list`). Protocole `1.22.0`.
- Un agent externe peut créer un projet vide (`create_project`) et proposer son
  brief (`propose_brief`), validés dans l'application ; protocole `1.21.0`,
  commandes `see project new` et `see propose brief`.
- **Agents externes (aperçu)** : Réglages → Agents externes active une
  passerelle locale, désactivée par défaut. Un agent IA (Claude Code, Codex,
  Claude Desktop…) lance `see-the-future mcp` et rejoint l'application ouverte
  par une socket réservée à l'utilisateur, authentifiée par un jeton du
  trousseau ; aucun port réseau. Révocation en un clic. Huit outils de
  lecture : projets, scénarios, runs finaux, résultats P10/P50/P90 avec
  graine, provenance d'un chiffre, référentiels et modèles. Quatre outils de
  calcul : simulation draft ou finale (enregistrée), comparaison de runs,
  recherche d'objectif et sensibilité, avec progression et annulation ; ils
  ne passent jamais devant le cockpit. Réponses nettoyées (clés, chemins,
  courriels) et plafonnées à 64 Ko, 60 appels par minute (plan V4, ADR 0022
  et 0023).
- Propositions d'agents externes : hypothèses, événements, projet depuis un
  modèle, export du dossier. Rien n'est écrit sans un clic dans la fenêtre de
  validation (diff calculé par l'application, refus automatique après
  2 minutes) ; une proposition acceptée crée une branche « proposée par … »
  sans changer la branche active. « Toujours autoriser » par outil et par
  agent, révocable dans les réglages. Migration `0008` (journal des appels et
  règles), protocole `1.19.0`.
- Réglages des agents externes : décision par outil pour tous les agents
  (Autoriser, Demander, Refuser) avec « Rétablir », journal des 100 derniers
  appels filtrable par agent et effaçable, configuration Codex, révocation
  confirmée, et indicateur « Un agent consulte vos projets » dans l'en-tête.
- Commande `see` (alias de `see-the-future cli`) : une commande par outil de
  la passerelle, sortie JSON identique à MCP hors terminal, codes de sortie
  (2 usage, 3 application fermée, 4 refusé, 5 moteur), installation sans
  droits administrateur depuis les réglages et Skill `see-the-future`.
- Vue MCP Apps « résultats d'un run » : les clients qui la prennent en charge
  (Claude Desktop…) affichent l'éventail P10–P90 de trésorerie et les KPI avec
  la graine sous `get_results` et `run_simulation`, rendus par See The Future
  sans réseau ; repli texte inchangé pour les autres clients.
- Installation dans Claude Desktop (macOS, Windows) : le bouton crée un
  paquet `.mcpb` local, sans secret, montre la commande exacte puis l'ouvre.
- Durcissement de la passerelle : tests de sécurité (aucun port TCP, jeton
  jamais journalisé, projet piégé, refus et délai sans écriture, messages
  malformés) ; section « Agents IA externes » dans la politique de
  confidentialité ; règles V4 dans `CLAUDE.md` ; checklist de release.
- Fournisseur **Cloudflare Workers AI** : Account ID dans le profil, token dans
  le trousseau, modèles lus dans le catalogue Cloudflare (appel d'outils
  requis, modèles retirés exclus), `llama-4-scout` par défaut. Quota gratuit
  épuisé, token refusé et modèle retiré produisent des messages lisibles
  (ADR 0021).

- Cockpit interactif : hypothèses, événements, surface 2D, recherche d'objectif
  et vue 3D avec repli 2D.
- Simulation progressive reproductible : drafts réactifs, runs finaux de
  5 000 tirages, annulation et reprise.
- Persistance locale : projets, scénarios, runs finaux, versions nommées,
  branches archivables et exports `.simproj`.
- Provenance des hypothèses, panneau « D'où vient ce chiffre ? » et explication
  LLM vérifiée numériquement, avec repli déterministe hors ligne.
- Projet d'exemple `retail-depot-brazzaville` importable, avec branches et
  hypothèses sourcées.
- Dossier de pitch Markdown **et PDF**, généré hors ligne à partir d'un run
  final persisté, sans recalcul.
- Parcours guidé local, mémorisé par projet et non bloquant.
- Diagnostic local exportable, avec masquage des clés, chemins, courriels et
  noms de projets.
- Journal local des erreurs, désactivé par défaut, sans envoi réseau.
- Journal technique local toujours actif (`desktop.log`, rotation à 2 Mo),
  nettoyé des clés et du dossier personnel, inclus dans l'export de diagnostic ;
  la politique de confidentialité est mise à jour en conséquence.
- Réponse de l'agent affichée au fil de l'eau, outil en cours visible et
  bouton « Annuler » pendant un tour (protocole `1.17.0`, ADR 0020).
- Bandeau « Moteur local arrêté » et redémarrage automatique du sidecar dès le
  lancement, suspendu après cinq arrêts en une minute.
- Écran « À propos » : versions, licence MIT, mentions de transparence et
  résumé de confidentialité/CGU.

### Sécurité

- Clés d'API uniquement dans le trousseau du système.
- Aucune télémétrie automatique dans cette version.
- Scripts générés exécutés uniquement après revue humaine et en sandbox.
- Protocole IPC `1.17.0` généré depuis une source unique.

### Corrigé

- Loi log-normale : l'écran Hypothèses et l'éditeur d'événements enregistraient la valeur
  au lieu de son logarithme, ce qui faisait échouer la simulation. Les scénarios touchés
  sont réparés au prochain enregistrement.
- Écran Hypothèses : enregistrer ne remplace plus la source et la confiance des lignes
  inchangées par « utilisateur ».
- Les limites publiées des outils (longueurs, formats, taille de grille, nombre
  d'évaluations) sont vérifiées par la passerelle pour chaque appel.
- Un run final lancé par un agent s'affiche sans recharger le projet (protocole
  `1.20.0`), et un run d'une branche `agent/…` n'est plus présenté comme celui du
  scénario courant.
- Agents externes, après essais réels avec Claude Code et OpenCode :
  - réponses conformes à la révision MCP `2026-07-28` (`resultType`, cache,
    codes d'erreur) : OpenCode refusait tous les outils ;
  - nom de l'agent lu dans `_meta` : il s'affichait « agent », et « Toujours
    autoriser » aurait valu pour tous les clients récents ;
  - une valeur proposée seule déplace la loi et ses bornes en proportion, au
    lieu de supprimer l'incertitude ; l'ancienne source n'est plus conservée ;
  - fenêtre de validation : plus de débordement, boutons toujours visibles,
    champs vides absents du diff.
- Un projet créé depuis un modèle s'ouvre sur son scénario de base, et non sur
  une variante.
- Cases à cocher étirées sur toute la largeur.
- L'analyse de sensibilité affiche des parts de variance en pourcentage, et non
  « 0 FCFA ».

- Passerelle des agents : le libellé des événements et le nom interne du
  scénario renvoyés par `get_project` sont désormais balisés comme texte de
  l'utilisateur (`userText`), comme le reste des saisies.

- Pendant un tour d'agent, seuls l'entretien, le brief, les hypothèses et la
  liste des projets sont verrouillés : le cockpit de simulation reste
  utilisable.
- Un seul client HTTP par tour d'agent au lieu d'un par itération, et les
  simulations lancées par l'agent utilisent la qualité `final` du moteur
  (5 000 runs) au lieu de 10 000.
- Entretien : envoi avec Entrée (Maj+Entrée pour aller à la ligne), noms
  d'outils lisibles, plus d'identifiant technique dans les permissions.
- L'interface ne se fige plus pendant un appel IA, le sidecar continue de
  servir les autres requêtes, et un message non envoyé n'est plus perdu.
- Une exception d'affichage n'aboutit plus à un écran blanc : un message
  permet de réafficher l'écran ou de revenir aux projets.
- Les erreurs fournisseur, budget, délai et arrêt du moteur sont affichées en
  langage clair, avec accès direct aux réglages quand c'est utile.
- `protocol:check` ne signale plus de faux écart sur Windows : les fichiers
  générés sont comparés après normalisation des fins de ligne et déclarés en
  `eol=lf` dans `.gitattributes`.
- Un démontage du cockpit n'émet plus de draft ou de final différé, ce qui
  rendait le test de conservation des axes de surface instable.
- `cargo test` sous Windows n'échoue plus au démarrage en
  `STATUS_ENTRYPOINT_NOT_FOUND` : le manifeste Common Controls v6 est embarqué
  dans les binaires de test comme dans l'exécutable.

### Limites connues

- Signature Windows, installateur Linux et mises à jour signées à finaliser
  avec le porteur du certificat.
- Validation juridique des textes provisoires en attente.
- Test utilisateur « premier résultat en moins de 2 minutes » non encore
  consigné sur la machine de référence modeste.
- Le pack de benchmarks `cg-brazzaville-retail-2026.2` n'est pas encore signé ;
  l'exemple utilise `2026.1`.
