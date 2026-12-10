import { LEGAL_COMPANY } from "@/lib/legal/company";

type PrivacyPolicyBodyProps = {
  locale: "en" | "fr";
};

export function PrivacyPolicyBody({ locale }: PrivacyPolicyBodyProps) {
  if (locale === "fr") {
    return <PrivacyPolicyBodyFr />;
  }

  return <PrivacyPolicyBodyEn />;
}

function PrivacyPolicyBodyEn() {
  return (
    <>
      <p>
        This Privacy Policy explains how <strong>{LEGAL_COMPANY.name}</strong> (“we”, “us”, “our”)
        processes personal data when you visit our website, request access to, or use{" "}
        <strong>{LEGAL_COMPANY.brand}</strong> (the “Service”). {LEGAL_COMPANY.name} is the data
        controller for the processing described below.
      </p>

      <section>
        <h2>1. Who we are</h2>
        <p>
          <strong>{LEGAL_COMPANY.name}</strong>
          <br />
          {LEGAL_COMPANY.addressLine}
          <br />
          SIREN: {LEGAL_COMPANY.siren} · SIRET: {LEGAL_COMPANY.siret}
          <br />
          VAT: {LEGAL_COMPANY.vat}
          <br />
          Email:{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>
        </p>
      </section>

      <section>
        <h2>2. Scope</h2>
        <p>
          This policy applies to visitors of our public website, users who create or access an
          account, workspace members invited by an administrator, and individuals whose data is
          stored in a customer workspace (for example contacts or companies entered by our
          customers).
        </p>
        <p>
          When a workspace administrator stores personal data about third parties in OSTRATA, that
          administrator is generally the data controller for that CRM data. We act as a processor on
          their instructions, subject to our agreement with the workspace owner.
        </p>
      </section>

      <section>
        <h2>3. Data we collect</h2>
        <h3>Account and profile data</h3>
        <p>
          When you register or are invited, we may collect your name, email address, username,
          phone number, profile photo, authentication identifiers, and workspace role.
        </p>
        <h3>Workspace and CRM data</h3>
        <p>
          You and your teammates may create records, files, notes, views, permissions, and
          configuration data in your workspace. The content depends on how your organization uses
          the Service.
        </p>
        <h3>Usage and technical data</h3>
        <p>
          We collect logs and metadata needed to operate and secure the Service, such as IP address,
          browser type, device information, timestamps, API requests, error reports, and actions
          taken in the product.
        </p>
        <h3>AI-assisted features</h3>
        <p>
          If you use Pilot or other AI features, we process the messages, commands, and relevant
          workspace context needed to respond. Do not submit sensitive personal data unless your
          organization has approved that use.
        </p>
        <h3>Integrations</h3>
        <p>
          If you connect third-party services (for example Google Gmail, Google Calendar, or Google
          Drive), we receive the data you authorize through those integrations, such as messages,
          calendar events, or file metadata and content needed to provide the feature.
        </p>
        <h3>Communications</h3>
        <p>
          If you contact us or join a waitlist, we process the information you provide, such as your
          email address and message content.
        </p>
      </section>

      <section>
        <h2>4. How we use data</h2>
        <p>We use personal data to:</p>
        <ul>
          <li>provide, maintain, and improve the Service;</li>
          <li>authenticate users and enforce permissions and workspace isolation;</li>
          <li>operate AI-assisted workflows you request;</li>
          <li>connect authorized third-party integrations;</li>
          <li>respond to support requests and product communications;</li>
          <li>monitor security, prevent abuse, and comply with legal obligations;</li>
          <li>analyze aggregated or de-identified usage to improve reliability and features.</li>
        </ul>
      </section>

      <section>
        <h2>5. Legal bases (EEA and UK users)</h2>
        <p>Where applicable law requires a legal basis, we rely on:</p>
        <ul>
          <li>
            <strong>Contract</strong> — to create and administer your account and deliver the
            Service;
          </li>
          <li>
            <strong>Legitimate interests</strong> — to secure the platform, prevent fraud, and
            improve the product, balanced against your rights;
          </li>
          <li>
            <strong>Consent</strong> — where required for optional communications or integrations;
          </li>
          <li>
            <strong>Legal obligation</strong> — where we must retain or disclose information under
            law.
          </li>
        </ul>
      </section>

      <section>
        <h2>6. Sharing and processors</h2>
        <p>
          We do not sell your personal data. We share data only with service providers that help us
          operate the Service, such as hosting, database, authentication, email delivery, analytics,
          and AI infrastructure providers. These providers process data on our instructions and
          under appropriate contractual safeguards.
        </p>
        <p>
          We may also disclose information if required by law, to protect rights and safety, or in
          connection with a merger, acquisition, or asset sale, subject to applicable law.
        </p>
      </section>

      <section>
        <h2>7. Google Workspace APIs and Limited Use</h2>
        <p>
          The use of information received from Google Workspace APIs will adhere to the Google API
          Services User Data Policy, including the Limited Use requirements.
        </p>
        <p>
          When you connect Gmail, Google Calendar, or Google Drive, we use that data only to provide
          user-facing OSTRATA features you request: reading and sending mail, listing, creating,
          updating, and deleting calendar events, and searching or indexing Drive files so Pilot can
          answer questions about documents your workspace already has. We do not sell Google user
          data. We do not use it for advertising. We do not use raw, aggregated, anonymized, or
          derived Google Workspace user data to create, train, or improve foundational or generalized
          machine-learning or artificial-intelligence models.
        </p>
        <p>
          If you use Pilot while Google integrations are connected, authorized Gmail, Calendar, or
          Drive content may be sent as inference context to our AI subprocessors. AI requests are
          routed through Vercel AI Gateway (Vercel Inc.), which forwards them to the underlying
          model providers — currently paid APIs from OpenAI, Anthropic, Google Gemini, Alibaba
          Cloud Model Studio / Qwen, and comparable model providers available through the gateway.
          Those providers process the data to generate a response for that request. We select plans
          and contractual terms under which the gateway and providers do not use that customer API
          content to train their generalized models. We do not operate self-hosted copies of those
          models. Drive file text may also be embedded (currently sent directly to OpenAI&apos;s
          embeddings API, without the gateway) and stored in your workspace so Pilot can retrieve
          it later for that workspace only.
        </p>
        <p>
          You can disconnect Google integrations in OSTRATA at any time, and you can revoke OSTRATA
          access in your Google Account permissions.
        </p>
      </section>

      <section>
        <h2>8. International transfers</h2>
        <p>
          Your data may be processed in countries outside your own, including within the European
          Economic Area and other jurisdictions where our providers operate. Where required, we use
          appropriate safeguards such as Standard Contractual Clauses or equivalent mechanisms.
        </p>
      </section>

      <section>
        <h2>9. Retention</h2>
        <p>
          We retain personal data for as long as needed to provide the Service, fulfill the purposes
          described in this policy, resolve disputes, enforce agreements, and comply with legal
          obligations. Workspace data is retained while the workspace remains active and for a
          limited period afterward unless deletion is requested earlier in accordance with our Terms
          of Service.
        </p>
      </section>

      <section>
        <h2>10. Security</h2>
        <p>
          We implement technical and organizational measures designed to protect personal data,
          including access controls, encryption in transit, tenant isolation, and monitoring.
          No method of transmission or storage is completely secure, and we cannot guarantee absolute
          security.
        </p>
      </section>

      <section>
        <h2>11. Your rights</h2>
        <p>
          Depending on your location, you may have rights to access, rectify, erase, restrict,
          object to, or port your personal data, and to withdraw consent where processing is based on
          consent. You may also lodge a complaint with your local supervisory authority.
        </p>
        <p>
          In France, the supervisory authority is the CNIL (
          <a href="https://www.cnil.fr" rel="noopener noreferrer" target="_blank">
            www.cnil.fr
          </a>
          ).
        </p>
        <p>
          To exercise your rights, contact us at{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>. If your
          data is stored in a customer workspace, you may also need to contact that workspace
          administrator.
        </p>
      </section>

      <section>
        <h2>12. Cookies and similar technologies</h2>
        <p>
          We use essential cookies and local storage needed for authentication, session management,
          security, and theme preferences. With your consent, we also use advertising cookies from
          Meta and ChatGPT Ads to measure sign-ups and campaign performance. You can accept or refuse
          those cookies from the banner on the site.
        </p>
      </section>

      <section>
        <h2>13. Children</h2>
        <p>
          The Service is not directed to children under 16, and we do not knowingly collect personal
          data from them. If you believe a child has provided us data, contact us and we will take
          appropriate steps to delete it.
        </p>
      </section>

      <section>
        <h2>14. Changes</h2>
        <p>
          We may update this Privacy Policy from time to time. We will post the revised version on
          this page and update the “Last updated” date. Material changes may also be communicated
          through the Service or by email where appropriate.
        </p>
      </section>

      <section>
        <h2>15. Contact</h2>
        <p>
          Questions about this policy or our data practices can be sent to{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>.
        </p>
      </section>
    </>
  );
}

function PrivacyPolicyBodyFr() {
  return (
    <>
      <p>
        La présente Politique de confidentialité décrit la manière dont{" "}
        <strong>{LEGAL_COMPANY.name}</strong> (« nous », « notre », « nos ») traite les données à
        caractère personnel lorsque vous consultez notre site web, demandez l&apos;accès au Service
        ou utilisez <strong>{LEGAL_COMPANY.brand}</strong> (le « Service »). {LEGAL_COMPANY.name}{" "}
        est responsable du traitement des données décrit ci-dessous.
      </p>

      <section>
        <h2>1. Qui sommes-nous ?</h2>
        <p>
          <strong>{LEGAL_COMPANY.name}</strong>
          <br />
          {LEGAL_COMPANY.addressLine}
          <br />
          SIREN : {LEGAL_COMPANY.siren} · SIRET : {LEGAL_COMPANY.siret}
          <br />
          TVA : {LEGAL_COMPANY.vat}
          <br />
          E-mail :{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>
        </p>
      </section>

      <section>
        <h2>2. Champ d&apos;application</h2>
        <p>
          La présente politique s&apos;applique aux visiteurs de notre site web public, aux
          utilisateurs qui créent ou accèdent à un compte, aux membres d&apos;un espace de travail
          invités par un administrateur, ainsi qu&apos;aux personnes dont les données sont
          enregistrées dans un espace client (par exemple des contacts ou des entreprises saisis
          par nos clients).
        </p>
        <p>
          Lorsqu&apos;un administrateur d&apos;espace de travail enregistre des données à caractère
          personnel concernant des tiers dans OSTRATA, cet administrateur est généralement
          responsable du traitement de ces données CRM. Nous agissons en qualité de sous-traitant
          conformément à ses instructions, dans le cadre de notre accord avec le propriétaire de
          l&apos;espace de travail.
        </p>
      </section>

      <section>
        <h2>3. Données que nous collectons</h2>
        <h3>Données de compte et de profil</h3>
        <p>
          Lorsque vous vous inscrivez ou êtes invité, nous pouvons collecter votre nom, votre
          adresse e-mail, votre identifiant, votre numéro de téléphone, votre photo de profil, vos
          identifiants d&apos;authentification et votre rôle au sein de l&apos;espace de travail.
        </p>
        <h3>Données d&apos;espace de travail et CRM</h3>
        <p>
          Vous et vos collaborateurs pouvez créer des enregistrements, des fichiers, des notes, des
          vues, des autorisations et des données de configuration dans votre espace de travail. Le
          contenu dépend de la manière dont votre organisation utilise le Service.
        </p>
        <h3>Données d&apos;utilisation et techniques</h3>
        <p>
          Nous collectons les journaux et métadonnées nécessaires au fonctionnement et à la sécurité
          du Service, tels que l&apos;adresse IP, le type de navigateur, les informations sur
          l&apos;appareil, les horodatages, les requêtes API, les rapports d&apos;erreur et les
          actions effectuées dans le produit.
        </p>
        <h3>Fonctionnalités assistées par l&apos;IA</h3>
        <p>
          Si vous utilisez Pilot ou d&apos;autres fonctionnalités d&apos;IA, nous traitons les
          messages, commandes et le contexte pertinent de l&apos;espace de travail nécessaires pour
          répondre. N&apos;envoyez pas de données à caractère personnel sensibles sauf si votre
          organisation a approuvé cette utilisation.
        </p>
        <h3>Intégrations</h3>
        <p>
          Si vous connectez des services tiers (par exemple Gmail, Google Calendar ou Google Drive),
          nous recevons les données que vous autorisez via ces intégrations, telles que les messages,
          les événements de calendrier ou les métadonnées et contenus de fichiers nécessaires à la
          fourniture de la fonctionnalité.
        </p>
        <h3>Communications</h3>
        <p>
          Si vous nous contactez ou rejoignez une liste d&apos;attente, nous traitons les
          informations que vous fournissez, telles que votre adresse e-mail et le contenu de votre
          message.
        </p>
      </section>

      <section>
        <h2>4. Comment nous utilisons les données</h2>
        <p>Nous utilisons les données à caractère personnel pour :</p>
        <ul>
          <li>fournir, maintenir et améliorer le Service ;</li>
          <li>authentifier les utilisateurs et appliquer les autorisations et l&apos;isolation des espaces de travail ;</li>
          <li>exploiter les flux de travail assistés par l&apos;IA que vous demandez ;</li>
          <li>connecter les intégrations tierces autorisées ;</li>
          <li>répondre aux demandes d&apos;assistance et aux communications produit ;</li>
          <li>surveiller la sécurité, prévenir les abus et respecter nos obligations légales ;</li>
          <li>
            analyser une utilisation agrégée ou anonymisée afin d&apos;améliorer la fiabilité et les
            fonctionnalités.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Bases juridiques (utilisateurs de l&apos;EEE et du Royaume-Uni)</h2>
        <p>Lorsque la loi applicable exige une base juridique, nous nous fondons sur :</p>
        <ul>
          <li>
            <strong>L&apos;exécution du contrat</strong> — pour créer et administrer votre compte et
            fournir le Service ;
          </li>
          <li>
            <strong>L&apos;intérêt légitime</strong> — pour sécuriser la plateforme, prévenir la
            fraude et améliorer le produit, dans le respect de vos droits ;
          </li>
          <li>
            <strong>Le consentement</strong> — lorsque requis pour les communications ou intégrations
            facultatives ;
          </li>
          <li>
            <strong>L&apos;obligation légale</strong> — lorsque nous devons conserver ou divulguer des
            informations en vertu de la loi.
          </li>
        </ul>
      </section>

      <section>
        <h2>6. Partage et sous-traitants</h2>
        <p>
          Nous ne vendons pas vos données à caractère personnel. Nous partageons des données
          uniquement avec des prestataires qui nous aident à exploiter le Service, tels que
          l&apos;hébergement, la base de données, l&apos;authentification, l&apos;envoi d&apos;e-mails,
          l&apos;analyse et les fournisseurs d&apos;infrastructure d&apos;IA. Ces prestataires
          traitent les données conformément à nos instructions et dans le cadre de garanties
          contractuelles appropriées.
        </p>
        <p>
          Nous pouvons également divulguer des informations si la loi l&apos;exige, pour protéger
          des droits et la sécurité, ou dans le cadre d&apos;une fusion, acquisition ou cession
          d&apos;actifs, sous réserve de la loi applicable.
        </p>
      </section>

      <section>
        <h2>7. APIs Google Workspace et utilisation limitée (Limited Use)</h2>
        <p>
          The use of information received from Google Workspace APIs will adhere to the Google API
          Services User Data Policy, including the Limited Use requirements.
        </p>
        <p>
          Lorsque vous connectez Gmail, Google Calendar ou Google Drive, nous utilisons ces données
          uniquement pour fournir les fonctionnalités OSTRATA que vous demandez : lecture et envoi
          d&apos;e-mails, consultation, création, mise à jour et suppression d&apos;événements de
          calendrier, et recherche ou indexation de fichiers Drive afin que Pilot puisse répondre à
          des questions sur les documents déjà présents dans votre espace. Nous ne vendons pas les
          données utilisateur Google. Nous ne les utilisons pas à des fins publicitaires. Nous
          n&apos;utilisons pas les données Google Workspace, brutes, agrégées, anonymisées ou
          dérivées, pour créer, entraîner ou améliorer des modèles d&apos;apprentissage automatique
          ou d&apos;intelligence artificielle fondationnels ou généralisés.
        </p>
        <p>
          Si vous utilisez Pilot alors que des intégrations Google sont connectées, le contenu Gmail,
          Calendar ou Drive autorisé peut être envoyé comme contexte d&apos;inférence à nos
          sous-traitants d&apos;IA. Les requêtes d&apos;IA transitent par Vercel AI Gateway (Vercel
          Inc.), qui les transmet aux fournisseurs de modèles sous-jacents — actuellement les API
          payantes d&apos;OpenAI, Anthropic, Google Gemini, Alibaba Cloud Model Studio / Qwen et
          des fournisseurs de modèles comparables accessibles via cette passerelle. Ces
          prestataires traitent les données pour générer une réponse à cette demande. Nous
          choisissons des offres et des conditions contractuelles selon lesquelles la passerelle et
          les fournisseurs n&apos;utilisent pas ce contenu d&apos;API client pour entraîner leurs
          modèles généralisés. Nous n&apos;exploitons pas de copies auto-hébergées de ces modèles.
          Le texte des fichiers Drive peut également être vectorisé (actuellement envoyé
          directement à l&apos;API d&apos;embeddings d&apos;OpenAI, sans passer par la passerelle)
          et stocké dans votre espace afin que Pilot puisse le retrouver ultérieurement, uniquement
          pour cet espace.
        </p>
        <p>
          Vous pouvez déconnecter les intégrations Google dans OSTRATA à tout moment, et révoquer
          l&apos;accès d&apos;OSTRATA dans les autorisations de votre compte Google.
        </p>
      </section>

      <section>
        <h2>8. Transferts internationaux</h2>
        <p>
          Vos données peuvent être traitées dans des pays autres que le vôtre, y compris au sein de
          l&apos;Espace économique européen et dans d&apos;autres juridictions où nos prestataires
          opèrent. Lorsque la loi l&apos;exige, nous mettons en place des garanties appropriées,
          telles que les clauses contractuelles types ou des mécanismes équivalents.
        </p>
      </section>

      <section>
        <h2>9. Conservation</h2>
        <p>
          Nous conservons les données à caractère personnel aussi longtemps que nécessaire pour
          fournir le Service, atteindre les finalités décrites dans la présente politique, résoudre
          les litiges, faire respecter les accords et respecter nos obligations légales. Les données
          d&apos;espace de travail sont conservées tant que l&apos;espace reste actif et pendant une
          période limitée par la suite, sauf demande de suppression antérieure conformément à nos
          Conditions d&apos;utilisation.
        </p>
      </section>

      <section>
        <h2>10. Sécurité</h2>
        <p>
          Nous mettons en œuvre des mesures techniques et organisationnelles destinées à protéger
          les données à caractère personnel, notamment des contrôles d&apos;accès, le chiffrement
          en transit, l&apos;isolation des locataires et la surveillance. Aucune méthode de
          transmission ou de stockage n&apos;est totalement sécurisée, et nous ne pouvons garantir
          une sécurité absolue.
        </p>
      </section>

      <section>
        <h2>11. Vos droits</h2>
        <p>
          Selon votre localisation, vous pouvez disposer de droits d&apos;accès, de rectification,
          d&apos;effacement, de limitation, d&apos;opposition ou de portabilité de vos données à
          caractère personnel, ainsi que du droit de retirer votre consentement lorsque le traitement
          repose sur celui-ci. Vous pouvez également introduire une réclamation auprès de
          l&apos;autorité de contrôle compétente.
        </p>
        <p>
          En France, l&apos;autorité de contrôle est la CNIL (
          <a href="https://www.cnil.fr" rel="noopener noreferrer" target="_blank">
            www.cnil.fr
          </a>
          ).
        </p>
        <p>
          Pour exercer vos droits, contactez-nous à{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>. Si vos
          données sont enregistrées dans un espace client, vous devrez peut-être également contacter
          l&apos;administrateur de cet espace de travail.
        </p>
      </section>

      <section>
        <h2>12. Cookies et technologies similaires</h2>
        <p>
          Nous utilisons des cookies essentiels et un stockage local nécessaires à
          l&apos;authentification, à la gestion de session, à la sécurité et aux préférences de
          thème. Avec votre consentement, nous utilisons aussi des cookies publicitaires Meta et
          ChatGPT Ads pour mesurer les inscriptions et la performance des campagnes. Vous pouvez
          accepter ou refuser ces cookies depuis le bandeau du site.
        </p>
      </section>

      <section>
        <h2>13. Mineurs</h2>
        <p>
          Le Service ne s&apos;adresse pas aux enfants de moins de 16 ans, et nous ne collectons pas
          sciemment de données à caractère personnel les concernant. Si vous pensez qu&apos;un enfant
          nous a transmis des données, contactez-nous et nous prendrons les mesures appropriées pour
          les supprimer.
        </p>
      </section>

      <section>
        <h2>14. Modifications</h2>
        <p>
          Nous pouvons mettre à jour la présente Politique de confidentialité de temps à autre. Nous
          publierons la version révisée sur cette page et mettrons à jour la date de « Dernière mise
          à jour ». Les modifications substantielles pourront également être communiquées via le
          Service ou par e-mail, le cas échéant.
        </p>
      </section>

      <section>
        <h2>15. Contact</h2>
        <p>
          Toute question relative à la présente politique ou à nos pratiques en matière de données
          peut être adressée à{" "}
          <a href={`mailto:${LEGAL_COMPANY.contactEmail}`}>{LEGAL_COMPANY.contactEmail}</a>.
        </p>
      </section>
    </>
  );
}
