import { Link } from "@/i18n/navigation";
import { LEGAL_COMPANY } from "@/lib/legal/company";

type TermsOfServiceBodyProps = {
  locale: "en" | "fr";
};

export function TermsOfServiceBody({ locale }: TermsOfServiceBodyProps) {
  if (locale === "fr") {
    return <TermsOfServiceBodyFr />;
  }

  return <TermsOfServiceBodyEn />;
}

function TermsOfServiceBodyEn() {
  return (
    <>
      <p>
        These Terms of Service (“Terms”) govern access to and use of{" "}
        <strong>{LEGAL_COMPANY.brand}</strong>, the AI-piloted CRM platform operated by{" "}
        <strong>{LEGAL_COMPANY.name}</strong> (“we”, “us”, “our”). By creating an account, accepting
        an invitation, or using the Service, you agree to these Terms.
      </p>

      <section>
        <h2>1. Company information</h2>
        <p>
          <strong>{LEGAL_COMPANY.name}</strong> ({LEGAL_COMPANY.legalForm})
          <br />
          {LEGAL_COMPANY.addressLine}
          <br />
          SIREN: {LEGAL_COMPANY.siren} · SIRET: {LEGAL_COMPANY.siret}
          <br />
          VAT: {LEGAL_COMPANY.vat}
          <br />
          Contact:{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>
        </p>
      </section>

      <section>
        <h2>2. The Service</h2>
        <p>
          OSTRATA is a cloud software platform that lets organizations define custom data schemas,
          manage records and permissions, collaborate in isolated workspaces, use AI-assisted
          operations (“Pilot”), create live views, connect integrations, and access a REST API. We
          may add, change, or discontinue features from time to time.
        </p>
        <p>
          Access may be offered on an invitation, waitlist, or approved-registration basis. We
          reserve the right to approve or decline access requests at our discretion.
        </p>
      </section>

      <section>
        <h2>3. Eligibility and accounts</h2>
        <p>
          You must be at least 18 years old and able to enter a binding contract to use the Service.
          You are responsible for the accuracy of registration information and for maintaining the
          confidentiality of your credentials. Notify us promptly of any unauthorized use of your
          account.
        </p>
        <p>
          Workspace owners and administrators control membership, permissions, and data within their
          workspace. If you join as a member, you also agree to follow instructions and policies set
          by that workspace administrator.
        </p>
      </section>

      <section>
        <h2>4. Customer data and privacy</h2>
        <p>
          “Customer Data” means data you or your organization submit to or generate through the
          Service, including CRM records, files, messages, and configuration. You retain ownership of
          Customer Data. You grant us the rights necessary to host, process, transmit, and display
          Customer Data solely to provide and improve the Service, comply with law, and enforce these
          Terms.
        </p>
        <p>
          Our processing of personal data is described in our{" "}
          <Link href="/privacy">Privacy Policy</Link>. Where you process personal data about others
          in a workspace, you are responsible for having a lawful basis to do so and for providing
          any required notices.
        </p>
      </section>

      <section>
        <h2>5. Acceptable use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>use the Service in violation of law or third-party rights;</li>
          <li>upload malware, attempt unauthorized access, or interfere with platform security;</li>
          <li>reverse engineer or scrape the Service except where permitted by law;</li>
          <li>use the Service to send spam, phishing, or unlawful content;</li>
          <li>
            misuse AI features to generate harmful, deceptive, or infringing output, or to process
            highly sensitive data without appropriate safeguards;
          </li>
          <li>resell or sublicense the Service except as expressly authorized by us.</li>
        </ul>
        <p>
          We may investigate violations and suspend or terminate access where reasonably necessary to
          protect the Service, users, or third parties.
        </p>
      </section>

      <section>
        <h2>6. AI-assisted features</h2>
        <p>
          Pilot and related AI features generate responses based on your input and workspace context.
          Output may be incomplete or inaccurate. You are responsible for reviewing AI-generated
          results before relying on them for business, legal, financial, or operational decisions.
        </p>
        <p>
          Do not use AI features to process special categories of personal data unless your
          organization has implemented appropriate controls and you are legally permitted to do so.
        </p>
      </section>

      <section>
        <h2>7. Integrations and API</h2>
        <p>
          Optional integrations and API access are provided subject to applicable documentation,
          rate limits, and permission profiles. You are responsible for securing API keys and
          integration credentials issued to your workspace. Third-party services are governed by
          their own terms and privacy policies.
        </p>
      </section>

      <section>
        <h2>8. Intellectual property</h2>
        <p>
          We and our licensors own the Service, software, branding, documentation, and all related
          intellectual property, except for Customer Data. Subject to these Terms, we grant you a
          limited, non-exclusive, non-transferable right to use the Service for your internal
          business purposes during the term of access.
        </p>
        <p>
          You may provide feedback or suggestions. We may use feedback without restriction and
          without obligation to you.
        </p>
      </section>

      <section>
        <h2>9. Fees, pricing, and taxes</h2>
        <p>
          Paid access to the Service is offered on a <strong>per-seat</strong> basis. Each seat
          licenses one workspace member for seat-gated features. List prices, billing intervals, and
          any discounts are shown on our pricing pages and again at checkout or in a separate order
          form. Billing currency is euro (EUR) unless we expressly state otherwise.
        </p>
        <p>
          You may choose a monthly subscription or a prepaid yearly subscription where offered.
          Yearly pricing may include a discount relative to twelve times the monthly list price; the
          applicable rate is displayed before you confirm payment. Limits on seats you can purchase
          in a single transaction (if any) are shown in the product at the time of purchase; your
          total seat pool may grow over time by buying additional seats.
        </p>
        <h3>9.1 Prices exclude VAT (HT)</h3>
        <p>
          Unless we expressly state otherwise, list prices and amounts shown before tax are{" "}
          <strong>exclusive of VAT and other applicable taxes</strong> (hors taxes / HT). Applicable
          VAT or sales tax is calculated at checkout and on invoices using Stripe Tax, based on your
          billing address, any valid tax identification number you provide (such as an EU VAT ID),
          and our tax registrations. Where tax applies, invoices and payment screens show the
          tax-exclusive amount, the tax amount, and the total including tax (TTC).
        </p>
        <p>
          You are responsible for providing accurate billing and tax information. If you are
          entitled to a reverse-charge or zero-rated treatment and provide a valid VAT ID, tax may
          be adjusted accordingly under applicable rules. We do not guarantee a particular tax
          outcome; the amount charged is the amount determined by the payment provider at the time
          of invoice or payment.
        </p>
        <h3>9.2 Trials, renewals, and seat changes</h3>
        <p>
          Self-serve purchases may include a trial period as described at checkout. Trial
          eligibility, duration, and whether seats are charged immediately (for example when you
          select more than one seat, or when you add seats during a trial) are presented before you
          confirm and form part of your order. After a paid period starts, subscriptions renew
          automatically at the then-applicable rate until cancelled through the Service or as
          otherwise provided.
        </p>
        <p>
          Adding seats mid-cycle may create an immediate prorated charge as shown at purchase.
          Reducing seats or cancelling takes effect according to the options available in the
          billing settings and applicable Stripe subscription rules. Non-payment may result in
          suspension or loss of seat-gated access. Unless otherwise stated or required by law, fees
          already paid are non-refundable.
        </p>
        <h3>9.3 Price changes</h3>
        <p>
          We may change list prices and discounts for future periods with reasonable notice through
          the Service, email, or updated pricing pages. Changes do not retroactively alter amounts
          already invoiced. Continued use after a price change takes effect for your renewal or new
          purchases constitutes acceptance of the updated rates for those periods.
        </p>
      </section>

      <section>
        <h2>10. Confidentiality</h2>
        <p>
          Each party may receive non-public information from the other. The receiving party will use
          reasonable care to protect confidential information and will use it only for purposes
          related to the Service. This obligation does not apply to information that is public,
          independently developed, or lawfully obtained from a third party without restriction.
        </p>
      </section>

      <section>
        <h2>11. Availability and support</h2>
        <p>
          We strive to keep the Service available and secure, but uninterrupted or error-free
          operation is not guaranteed. Maintenance, updates, and events outside our reasonable
          control may cause temporary interruptions. Support channels and service levels, if any, may
          be described separately.
        </p>
      </section>

      <section>
        <h2>12. Disclaimer</h2>
        <p>
          To the fullest extent permitted by law, the Service is provided “as is” and “as available”.
          We disclaim all warranties, whether express, implied, or statutory, including implied
          warranties of merchantability, fitness for a particular purpose, and non-infringement.
        </p>
      </section>

      <section>
        <h2>13. Limitation of liability</h2>
        <p>
          To the fullest extent permitted by law, neither we nor our affiliates, officers,
          employees, or suppliers will be liable for indirect, incidental, special, consequential, or
          punitive damages, or for loss of profits, revenue, data, or goodwill, arising from or
          related to the Service or these Terms.
        </p>
        <p>
          Our total liability for any claim arising out of or relating to the Service or these Terms
          is limited to the greater of (a) the amounts you paid us for the Service in the twelve
          months before the event giving rise to the claim, or (b) one hundred euros (€100), except
          where liability cannot be limited under applicable law.
        </p>
      </section>

      <section>
        <h2>14. Indemnity</h2>
        <p>
          You will defend and indemnify us against third-party claims arising from your Customer Data,
          your use of the Service in violation of these Terms, or your violation of law or third-party
          rights, except to the extent caused by our breach of these Terms.
        </p>
      </section>

      <section>
        <h2>15. Suspension and termination</h2>
        <p>
          You may stop using the Service at any time. We may suspend or terminate access if you
          materially breach these Terms, if required by law, or if continued provision becomes
          impractical. Upon termination, your right to use the Service ends. We may retain or delete
          Customer Data in accordance with our Privacy Policy, backup practices, and legal
          obligations.
        </p>
      </section>

      <section>
        <h2>16. Changes</h2>
        <p>
          We may modify these Terms from time to time. If changes are material, we will provide
          notice through the Service or by email where appropriate. Continued use after the effective
          date constitutes acceptance of the updated Terms.
        </p>
      </section>

      <section>
        <h2>17. Governing law and disputes</h2>
        <p>
          These Terms are governed by the laws of {LEGAL_COMPANY.governingLaw}, without regard to
          conflict-of-law rules. Unless mandatory law provides otherwise, the courts of Paris,
          France have exclusive jurisdiction over disputes arising out of or relating to these Terms
          or the Service.
        </p>
        <p>
          If you are a consumer in the European Union, you may also have rights under mandatory local
          consumer protection laws and may bring claims in the courts of your country of residence
          where applicable.
        </p>
      </section>

      <section>
        <h2>18. General</h2>
        <p>
          These Terms, together with the <Link href="/privacy">Privacy Policy</Link> and any
          applicable order form or workspace-specific agreement, form the entire agreement between
          you and us regarding the Service. If any provision is unenforceable, the remaining
          provisions remain in effect. Our failure to enforce a provision is not a waiver.
        </p>
        <p>
          Questions about these Terms can be sent to{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>.
        </p>
      </section>
    </>
  );
}

function TermsOfServiceBodyFr() {
  return (
    <>
      <p>
        Les présentes Conditions d&apos;utilisation (les « Conditions ») régissent l&apos;accès et
        l&apos;utilisation de <strong>{LEGAL_COMPANY.brand}</strong>, la plateforme CRM pilotée par
        l&apos;IA exploitée par <strong>{LEGAL_COMPANY.name}</strong> (« nous », « notre », « nos
        »). En créant un compte, en acceptant une invitation ou en utilisant le Service, vous
        acceptez les présentes Conditions.
      </p>

      <section>
        <h2>1. Informations sur la société</h2>
        <p>
          <strong>{LEGAL_COMPANY.name}</strong> ({LEGAL_COMPANY.legalForm})
          <br />
          {LEGAL_COMPANY.addressLine}
          <br />
          SIREN : {LEGAL_COMPANY.siren} · SIRET : {LEGAL_COMPANY.siret}
          <br />
          TVA : {LEGAL_COMPANY.vat}
          <br />
          Contact :{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>
        </p>
      </section>

      <section>
        <h2>2. Le Service</h2>
        <p>
          OSTRATA est une plateforme logicielle cloud qui permet aux organisations de définir des
          schémas de données personnalisés, de gérer des enregistrements et des autorisations, de
          collaborer dans des espaces de travail isolés, d&apos;utiliser des opérations assistées par
          l&apos;IA (« Pilot »), de créer des vues dynamiques, de connecter des intégrations et
          d&apos;accéder à une API REST. Nous pouvons ajouter, modifier ou supprimer des
          fonctionnalités de temps à autre.
        </p>
        <p>
          L&apos;accès peut être proposé sur invitation, liste d&apos;attente ou inscription
          approuvée. Nous nous réservons le droit d&apos;approuver ou de refuser les demandes
          d&apos;accès à notre discrétion.
        </p>
      </section>

      <section>
        <h2>3. Éligibilité et comptes</h2>
        <p>
          Vous devez avoir au moins 18 ans et être capable de conclure un contrat contraignant pour
          utiliser le Service. Vous êtes responsable de l&apos;exactitude des informations
          d&apos;inscription et de la confidentialité de vos identifiants. Informez-nous sans délai
          de toute utilisation non autorisée de votre compte.
        </p>
        <p>
          Les propriétaires et administrateurs d&apos;espaces de travail contrôlent
          l&apos;appartenance, les autorisations et les données au sein de leur espace. Si vous
          rejoignez un espace en tant que membre, vous acceptez également de respecter les
          instructions et politiques définies par l&apos;administrateur de cet espace.
        </p>
      </section>

      <section>
        <h2>4. Données client et confidentialité</h2>
        <p>
          Les « Données client » désignent les données que vous ou votre organisation soumettez ou
          générez via le Service, y compris les enregistrements CRM, fichiers, messages et
          configurations. Vous conservez la propriété des Données client. Vous nous accordez les
          droits nécessaires pour héberger, traiter, transmettre et afficher les Données client
          uniquement afin de fournir et d&apos;améliorer le Service, de respecter la loi et
          d&apos;appliquer les présentes Conditions.
        </p>
        <p>
          Notre traitement des données à caractère personnel est décrit dans notre{" "}
          <Link href="/privacy">Politique de confidentialité</Link>. Lorsque vous traitez des
          données à caractère personnel concernant des tiers dans un espace de travail, vous êtes
          responsable de disposer d&apos;une base juridique et de fournir les informations requises.
        </p>
      </section>

      <section>
        <h2>5. Utilisation acceptable</h2>
        <p>Vous vous engagez à ne pas :</p>
        <ul>
          <li>utiliser le Service en violation de la loi ou des droits de tiers ;</li>
          <li>
            téléverser des logiciels malveillants, tenter un accès non autorisé ou compromettre la
            sécurité de la plateforme ;
          </li>
          <li>
            procéder à une rétro-ingénierie ou à une extraction automatisée du Service, sauf
            autorisation légale ;
          </li>
          <li>utiliser le Service pour envoyer du spam, du hameçonnage ou du contenu illicite ;</li>
          <li>
            détourner les fonctionnalités d&apos;IA pour produire des contenus nuisibles, trompeurs
            ou contrefaisants, ou pour traiter des données hautement sensibles sans garanties
            appropriées ;
          </li>
          <li>
            revendre ou sous-licencier le Service, sauf autorisation expresse de notre part.
          </li>
        </ul>
        <p>
          Nous pouvons enquêter sur les violations et suspendre ou résilier l&apos;accès lorsque
          cela est raisonnablement nécessaire pour protéger le Service, les utilisateurs ou des
          tiers.
        </p>
      </section>

      <section>
        <h2>6. Fonctionnalités assistées par l&apos;IA</h2>
        <p>
          Pilot et les fonctionnalités d&apos;IA associées génèrent des réponses à partir de vos
          entrées et du contexte de l&apos;espace de travail. Les résultats peuvent être incomplets
          ou inexacts. Vous êtes responsable de vérifier les résultats générés par l&apos;IA avant
          de vous y fier pour des décisions commerciales, juridiques, financières ou opérationnelles.
        </p>
        <p>
          N&apos;utilisez pas les fonctionnalités d&apos;IA pour traiter des catégories particulières
          de données à caractère personnel, sauf si votre organisation a mis en place des contrôles
          appropriés et que vous y êtes légalement autorisé.
        </p>
      </section>

      <section>
        <h2>7. Intégrations et API</h2>
        <p>
          Les intégrations facultatives et l&apos;accès à l&apos;API sont fournis conformément à la
          documentation applicable, aux limites de débit et aux profils d&apos;autorisation. Vous
          êtes responsable de la sécurisation des clés API et des identifiants d&apos;intégration
          attribués à votre espace de travail. Les services tiers sont régis par leurs propres
          conditions et politiques de confidentialité.
        </p>
      </section>

      <section>
        <h2>8. Propriété intellectuelle</h2>
        <p>
          Nous et nos concédants détenons le Service, les logiciels, la marque, la documentation et
          l&apos;ensemble des droits de propriété intellectuelle associés, à l&apos;exception des
          Données client. Sous réserve des présentes Conditions, nous vous accordons un droit
          limité, non exclusif et non transférable d&apos;utiliser le Service à des fins internes
          pendant la durée de l&apos;accès.
        </p>
        <p>
          Vous pouvez nous transmettre des commentaires ou suggestions. Nous pouvons utiliser ces
          retours sans restriction et sans obligation envers vous.
        </p>
      </section>

      <section>
        <h2>9. Tarifs, prix et taxes</h2>
        <p>
          L&apos;accès payant au Service est proposé sur une base <strong>par siège</strong>. Chaque
          siège autorise un membre d&apos;espace de travail pour les fonctionnalités soumises à un
          siège. Les prix catalogue, intervalles de facturation et remises éventuelles figurent sur
          nos pages tarifaires et sont rappelés au paiement ou dans un bon de commande distinct. La
          devise de facturation est l&apos;euro (EUR), sauf indication contraire expresse.
        </p>
        <p>
          Vous pouvez choisir un abonnement mensuel ou un abonnement annuel prépayé lorsqu&apos;il
          est proposé. Le tarif annuel peut inclure une remise par rapport à douze fois le prix
          mensuel catalogue ; le tarif applicable est affiché avant confirmation du paiement. Les
          plafonds éventuels sur le nombre de sièges achetables en une seule transaction sont
          indiqués dans le produit au moment de l&apos;achat ; le total de sièges peut augmenter
          ensuite par des achats complémentaires.
        </p>
        <h3>9.1 Prix hors TVA (HT)</h3>
        <p>
          Sauf indication contraire expresse, les prix catalogue et montants affichés avant taxe
          sont <strong>hors TVA et autres taxes applicables</strong> (HT). La TVA ou taxe de vente
          applicable est calculée au paiement et sur les factures via Stripe Tax, en fonction de
          votre adresse de facturation, de tout numéro d&apos;identification fiscale valide que vous
          fournissez (par exemple un numéro de TVA UE) et de nos immatriculations fiscales. Lorsque
          la taxe s&apos;applique, les factures et écrans de paiement indiquent le montant HT, le
          montant de taxe et le total TTC.
        </p>
        <p>
          Vous êtes responsable de l&apos;exactitude de vos informations de facturation et
          fiscales. Si vous êtes éligible à une autoliquidation ou à un taux zéro et fournissez un
          numéro de TVA valide, la taxe peut être ajustée conformément aux règles applicables. Nous
          ne garantissons pas un résultat fiscal particulier ; le montant facturé est celui
          déterminé par le prestataire de paiement au moment de la facture ou du paiement.
        </p>
        <h3>9.2 Essais, renouvellements et modification des sièges</h3>
        <p>
          Les achats en libre-service peuvent inclure une période d&apos;essai décrite au moment du
          paiement. L&apos;éligibilité, la durée et le fait que des sièges soient facturés
          immédiatement (par exemple si vous choisissez plus d&apos;un siège, ou si vous ajoutez des
          sièges pendant un essai) sont présentés avant confirmation et font partie de votre
          commande. Après le début d&apos;une période payante, l&apos;abonnement se renouvelle
          automatiquement au tarif alors applicable jusqu&apos;à résiliation via le Service ou selon
          les modalités prévues.
        </p>
        <p>
          L&apos;ajout de sièges en cours de cycle peut entraîner une facturation au prorata
          immédiate, telle qu&apos;affichée à l&apos;achat. La réduction de sièges ou la
          résiliation prend effet selon les options disponibles dans les paramètres de facturation
          et les règles d&apos;abonnement Stripe applicables. Le non-paiement peut entraîner la
          suspension ou la perte d&apos;accès aux fonctionnalités liées aux sièges. Sauf indication
          contraire ou obligation légale, les sommes déjà payées ne sont pas remboursables.
        </p>
        <h3>9.3 Modifications de tarifs</h3>
        <p>
          Nous pouvons modifier les prix catalogue et remises pour les périodes futures moyennant un
          préavis raisonnable via le Service, e-mail ou pages tarifaires mises à jour. Les
          modifications ne changent pas rétroactivement les montants déjà facturés. La poursuite de
          l&apos;utilisation après l&apos;entrée en vigueur d&apos;un nouveau tarif pour votre
          renouvellement ou de nouveaux achats vaut acceptation des tarifs mis à jour pour ces
          périodes.
        </p>
      </section>

      <section>
        <h2>10. Confidentialité</h2>
        <p>
          Chaque partie peut recevoir des informations non publiques de l&apos;autre. La partie
          destinataire fera preuve d&apos;une diligence raisonnable pour protéger les informations
          confidentielles et ne les utilisera qu&apos;aux fins liées au Service. Cette obligation ne
          s&apos;applique pas aux informations publiques, développées indépendamment ou obtenues
          légalement auprès d&apos;un tiers sans restriction.
        </p>
      </section>

      <section>
        <h2>11. Disponibilité et assistance</h2>
        <p>
          Nous nous efforçons de maintenir le Service disponible et sécurisé, sans toutefois
          garantir un fonctionnement ininterrompu ou exempt d&apos;erreurs. La maintenance, les
          mises à jour et les événements indépendants de notre volonté raisonnable peuvent entraîner
          des interruptions temporaires. Les canaux d&apos;assistance et niveaux de service, le cas
          échéant, peuvent être décrits séparément.
        </p>
      </section>

      <section>
        <h2>12. Exclusion de garantie</h2>
        <p>
          Dans la mesure permise par la loi, le Service est fourni « en l&apos;état » et « selon
          disponibilité ». Nous excluons toute garantie, expresse, implicite ou légale, y compris
          les garanties implicites de qualité marchande, d&apos;adéquation à un usage particulier et
          de non-contrefaçon.
        </p>
      </section>

      <section>
        <h2>13. Limitation de responsabilité</h2>
        <p>
          Dans la mesure permise par la loi, ni nous ni nos affiliés, dirigeants, employés ou
          fournisseurs ne serons responsables des dommages indirects, accessoires, spéciaux,
          consécutifs ou punitifs, ni de la perte de bénéfices, de revenus, de données ou de
          clientèle, découlant du Service ou des présentes Conditions.
        </p>
        <p>
          Notre responsabilité totale pour toute réclamation relative au Service ou aux présentes
          Conditions est limitée au montant le plus élevé entre (a) les sommes que vous nous avez
          versées pour le Service au cours des douze mois précédant l&apos;événement à l&apos;origine
          de la réclamation, ou (b) cent euros (100 €), sauf lorsque la responsabilité ne peut être
          limitée en vertu de la loi applicable.
        </p>
      </section>

      <section>
        <h2>14. Indemnisation</h2>
        <p>
          Vous nous défendrez et indemniserez contre toute réclamation de tiers découlant de vos
          Données client, de votre utilisation du Service en violation des présentes Conditions, ou
          de votre violation de la loi ou des droits de tiers, sauf dans la mesure où cela
          résulterait d&apos;un manquement de notre part aux présentes Conditions.
        </p>
      </section>

      <section>
        <h2>15. Suspension et résiliation</h2>
        <p>
          Vous pouvez cesser d&apos;utiliser le Service à tout moment. Nous pouvons suspendre ou
          résilier l&apos;accès en cas de violation substantielle des présentes Conditions, si la
          loi l&apos;exige, ou si la poursuite de la fourniture devient impraticable. À la
          résiliation, votre droit d&apos;utiliser le Service prend fin. Nous pouvons conserver ou
          supprimer les Données client conformément à notre Politique de confidentialité, à nos
          pratiques de sauvegarde et à nos obligations légales.
        </p>
      </section>

      <section>
        <h2>16. Modifications</h2>
        <p>
          Nous pouvons modifier les présentes Conditions de temps à autre. En cas de modification
          substantielle, nous vous en informerons via le Service ou par e-mail, le cas échéant.
          La poursuite de l&apos;utilisation après la date d&apos;entrée en vigueur vaut
          acceptation des Conditions mises à jour.
        </p>
      </section>

      <section>
        <h2>17. Droit applicable et litiges</h2>
        <p>
          Les présentes Conditions sont régies par le droit {LEGAL_COMPANY.governingLaw === "France" ? "français" : LEGAL_COMPANY.governingLaw}, à l&apos;exclusion des règles de
          conflit de lois. Sauf disposition impérative contraire, les tribunaux de Paris, France,
          sont seuls compétents pour tout litige relatif aux présentes Conditions ou au Service.
        </p>
        <p>
          Si vous êtes un consommateur dans l&apos;Union européenne, vous pouvez également
          bénéficier de droits prévus par les lois impératives de protection des consommateurs de
          votre pays de résidence et introduire une action devant les tribunaux compétents, le cas
          échéant.
        </p>
      </section>

      <section>
        <h2>18. Dispositions générales</h2>
        <p>
          Les présentes Conditions, conjointement avec la{" "}
          <Link href="/privacy">Politique de confidentialité</Link> et tout bon de commande ou
          accord spécifique à un espace de travail applicable, constituent l&apos;intégralité de
          l&apos;accord entre vous et nous concernant le Service. Si une disposition est
          inapplicable, les autres dispositions demeurent en vigueur. Le fait de ne pas faire
          appliquer une disposition ne constitue pas une renonciation.
        </p>
        <p>
          Toute question relative aux présentes Conditions peut être adressée à{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>.
        </p>
      </section>
    </>
  );
}
