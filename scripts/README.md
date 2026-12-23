1. `donnees-test.sql` crée des données FICTIVES (préfixe « TEST- ») pour `maison-casa-test` (`jnbyhtzqlwuvfjnfhkga`) uniquement ; ne jamais le lancer sur la production.
2. Contenu : 2 organisations, 3 boutiques, 20 produits (15 offres, 11 variantes), 20 sous-commandes couvrant les 9 statuts, 6 avis publiés, 4 relevés, 4 clients sans connexion possible.
3. Avant chaque exécution, vérifier le ref du projet ; le script refuse aussi toute base sans le repère de test ou contenant des données non fictives.
4. Exécution : coller le fichier entier dans l'éditeur SQL du projet de test ; il est rejouable, n'ajoute aucun doublon et ne supprime rien.
5. Aucun compte, PIN ni secret n'est créé : rattacher ensuite un compte partenaire de test à une organisation « TEST- » pour voir les écrans.
