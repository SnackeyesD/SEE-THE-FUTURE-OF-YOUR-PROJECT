# Projet d'exemple — logiciel de réservation à Austin

> **Statut** : modèle pédagogique prêt à importer. **Aucune valeur n'est sourcée** :
> toutes sont des estimations de cadrage, marquées avec une confiance de 30 %.

## 1. À quoi sert ce modèle

Il montre le modèle de calcul `subscription` : des clients qui paient chaque mois,
des départs, un coût d'acquisition et un développement payé au départ.

1. importer le projet depuis l'écran **Projets** ;
2. lancer un calcul final avec la graine `42` ;
3. lire les clients actifs, le revenu mensuel récurrent et le seuil de rentabilité ;
4. comparer la branche « Moins de départs ».

## 2. Contenu du fichier

| Bloc | Rôle |
|---|---|
| `brief` | brief validé |
| `scenario` | scénario `subscription`, devise **USD**, horizon **36 mois** |
| `branches` | une variante « Moins de départs » |
| `seed` | graine de démonstration `42` |

## 3. Remplacer les estimations

Commencez par le taux de départ mensuel, le coût d'acquisition et le nombre de
nouveaux clients : ce sont les valeurs qui changent le plus le résultat.
