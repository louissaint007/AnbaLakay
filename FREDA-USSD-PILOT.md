# Test MonCash USSD sur une commande de 50 HTG
Ce chemin ne remplace ni Tranzak ni le premier pilote Freda Pay web. Il reste fermé par défaut. Aucun numéro de téléphone, identifiant client réel ou secret ne doit être commité.

Après la revue et le déploiement du code inactif :
1. Appliquer la migration avec le pilote USSD encore désactivé. Confirmer que la transaction du pilote web est intacte.
2. Vérifier que la nouvelle commande A4 est distincte, acceptée, à 50 HTG pour deux exemplaires, non payée, du compte acheteur désigné, et sans tentative Tranzak. Réserver son identifiant dans le registre Freda Pay privé avec le mode `ussd`, son acheteur et son montant.
3. Activer seulement en production avec `ANBA_FREDA_USSD_ORDER`, `ANBA_FREDA_USSD_BUYER` et `ANBA_FREDA_USSD_LIVE=enabled`. La clé Freda Pay Live déjà configurée est lue uniquement sur le serveur. Ne pas modifier la configuration de l’autre commande.
4. En compte acheteur, ouvrir `/freda-ussd.html?commande=<uuid>`, vérifier que 50 G sont affichés et qu’aucune demande n’est lancée à l’ouverture. Le client saisit son numéro et demande lui-même l’invite ; il confirme ensuite uniquement sur son téléphone.
5. Vérifier le résultat officiel via le bouton de statut, les frais, le montant crédité et la commande. Si l'envoi reste incertain, ne pas redéclencher ; contrôler la référence `ANBA-USSD-FREDA-<uuid>` auprès du marchand avant toute nouvelle tentative. Aucun retrait ni nouvel essai automatique.
