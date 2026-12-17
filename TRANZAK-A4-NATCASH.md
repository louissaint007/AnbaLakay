# NatCash pilote A4 via Tranzak

Le pilote de paiement A4 garde le périmètre actuel. Une commande prête peut proposer MonCash et NatCash. Le premier choix est enregistré atomiquement : une tentative déjà démarrée ne peut jamais changer de portefeuille ni générer un deuxième paiement. Une commande déjà payée ne sera pas redébitée. Le retour navigateur ne confirme rien sans lecture serveur et rapprochement de la transaction exacte.

## Préparation et déploiement

1. Vérifier l'état Actif de NatCash dans les méthodes du site marchand Tranzak. Sans débit, lire aussi GET /api/gateway/v1/payment-methods avec la clé déjà en place côté serveur. Ne journaliser ni la clé ni les URL munies de jetons.
2. Identifier l'hôte HTTPS du portail sur les documents officiels, dans un environnement Tranzak de test, ou par vérification réseau autorisée. La doc décrit le mécanisme mais ne publie pas l'hôte de redirection NatCash pour notre compte. Les domaines Tranzak existants sont acceptés ; aucun domaine tiers non vérifié ne doit être ajouté.
3. Appliquer la migration additive, déployer anba-a4-prepay, puis publier le code API et interface. Sans drapeau, MonCash continue; NatCash reste masqué. Vérifier un rapprochement MonCash et les états de commande, sans nouveau débit.
4. Pour activer sur le pilote seulement, configurer ANBA_A4_NATCASH_HOST (tranzak.co si le parcours approuvé reste sur ce domaine, ou sous-domaine Natcom exact vérifié) et ANBA_A4_NATCASH_ENABLED=true. Le serveur charge la disponibilité et les limites du marchand à l'affichage et avant de réserver une tentative. Une réponse absente ou inattendue désactive l'option au lieu de créer une transaction.
5. Tester NatCash en sandbox avec de vraies formes de réponse. Si une validation live reste indispensable, le propriétaire doit lui-même initier et confirmer la transaction ; aucun remboursement ou débit automatique. Un succès peut nécessiter environ deux minutes de vérification côté Tranzak.

Documentation : https://docs.tranzak.co/payments/checkout-sessions et https://docs.tranzak.co/payments/moncash-natcash.
