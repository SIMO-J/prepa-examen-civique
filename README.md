# Civique Révision

Site statique, mobile-first, pour réviser trois banques distinctes de l'examen civique.

## Banques intégrées

| Banque | Questions | Identifiants |
|---|---:|---|
| Carte de résident (CR) | 209 | q001–q209 |
| Carte de séjour pluriannuelle (CSP) | 190 | q210–q399 |
| Nationalité française (NAT) | 258 | q400–q657 |
| **Total** | **657** | |

Les questions, propositions et explications proviennent des trois documents Word fournis pour le projet. Les banques restent indépendantes. Les identifiants sont conservés. Les propositions sont mélangées à l'affichage.

## Lancer le site en local

Le site charge ses banques depuis des fichiers JSON. Il faut donc le servir avec un petit serveur HTTP plutôt que d'ouvrir `index.html` directement comme un fichier.

Avec Python :

```bash
python -m http.server 8000
```

Puis ouvrir `http://localhost:8000` dans le navigateur depuis le dossier du projet.

## Fonctionnalités

- Sélection indépendante CR, CSP ou NAT.
- Entraînement par thème, nombre de questions ou questions jamais vues.
- Sélection d'une réponse puis validation explicite : le choix reste modifiable avant validation.
- Simulation de 40 questions avec minuterie de 45 minutes.
- Navigation précédente/suivante, saut de question et accès direct par le navigateur numéroté.
- Modification des réponses pendant la simulation ; correction seulement à la fin.
- Historique des séances avec copie figée des questions, propositions mélangées, choix de l'utilisateur, bonne réponse et explication.
- Carnet des questions à revoir.
- Export et import JSON de la progression.

## Données et confidentialité

Aucun compte ni serveur applicatif n'est requis. La progression et l'historique sont conservés dans le `localStorage` du navigateur. Ils ne se synchronisent pas automatiquement entre appareils ou navigateurs. Utilisez l'export JSON pour sauvegarder ou transférer les données.

## Arborescence

```text
civique-revision/
├── index.html
├── README.md
├── data/
│   ├── banks.json
│   ├── questions-cr.json
│   ├── questions-csp.json
│   └── questions-nat.json
├── assets/
│   ├── css/styles.css
│   └── js/app.js
└── tests/validate_bank.py
```

## Vérification

Lancer :

```bash
python tests/validate_bank.py
```

La simulation reprend les paramètres de travail définis dans le projet (40 questions, 45 minutes). Le seuil de réussite de 80 % n'est pas présenté comme une règle officielle dans l'interface : les modalités officielles doivent être confirmées séparément pour chaque examen.

## Limites de cette première version

- Les données sont locales à un navigateur et ne sont pas partagées entre plusieurs personnes.
- Le comportement a été vérifié par validation des données et contrôle syntaxique ; un test manuel dans plusieurs vrais navigateurs et sur iPhone/Android reste à effectuer.
- Le contenu des documents source est reproduit tel qu'extrait ; cette intégration ne constitue pas une nouvelle vérification juridique des explications.
