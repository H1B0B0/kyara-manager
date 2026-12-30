import com.android.apksig.ApkVerifier;
import java.io.*;
import java.security.*;
import java.security.cert.X509Certificate;
import java.util.*;
import java.util.jar.*;
import javax.naming.ldap.LdapName;

// Run with Java 17 and the SDK build-tools' lib/apksigner.jar. No keystore access.
public final class VerifyDistribution {
    static String pin(String variable) {
        String value = System.getenv().getOrDefault(variable, "").strip().replace(":", "");
        if (!value.matches("[0-9a-fA-F]{64}")) throw new SecurityException("Missing or invalid " + variable);
        return value.toLowerCase(Locale.ROOT);
    }

    static void requireSigner(X509Certificate certificate, String expected) throws Exception {
        certificate.checkValidity();
        for (var field : new LdapName(certificate.getSubjectX500Principal().getName()).getRdns()) {
            if (field.getType().equalsIgnoreCase("CN") &&
                field.getValue().toString().strip().equalsIgnoreCase("Android Debug")) {
                throw new SecurityException("Android Debug is not a distribution signer");
            }
        }
        byte[] der = certificate.getEncoded();
        String actual = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(der));
        if (!actual.equals(expected)) throw new SecurityException("Certificate mismatch");
    }

    static void verifyApk(File file, String expected) throws Exception {
        var result = new ApkVerifier.Builder(file).build().verify();
        if (!result.isVerified() || !(result.isVerifiedUsingV2Scheme() || result.isVerifiedUsingV3Scheme())
                || result.getSignerCertificates().size() != 1) {
            throw new SecurityException("Expected one verified APK signer, scheme v2 or newer");
        }
        requireSigner(result.getSignerCertificates().get(0), expected);
        System.out.println(file.getName() + " verified APK signer SHA-256 " + expected);
    }

    static void verifyBundle(File file, String expected) throws Exception {
        // A certificate dump alone does not authenticate every entry. Include nested
        // META-INF payloads, excluding only the JAR signing metadata itself.
        try (JarFile jar = new JarFile(file, true)) {
            var names = new HashSet<String>();
            var entries = jar.entries();
            while (entries.hasMoreElements()) {
                JarEntry entry = entries.nextElement();
                String name = entry.getName();
                if (!names.add(name)) throw new SecurityException("Duplicate bundle entry");
                if (entry.isDirectory() || name.toUpperCase(Locale.ROOT).matches(
                        "META-INF/(MANIFEST\\.MF|[^/]+\\.(SF|RSA|DSA|EC))")) continue;
                try (var stream = jar.getInputStream(entry)) {
                    stream.transferTo(OutputStream.nullOutputStream());
                }
                var signers = entry.getCodeSigners();
                if (signers == null || signers.length != 1) throw new SecurityException("Unsigned or multisigned bundle entry: " + name);
                requireSigner((X509Certificate)signers[0].getSignerCertPath().getCertificates().get(0), expected);
            }
            if (!names.contains("base/manifest/AndroidManifest.xml") || !names.contains("BundleConfig.pb")) {
                throw new SecurityException("Incomplete bundle");
            }
        }
        System.out.println(file.getName() + " verified upload signer SHA-256 " + expected);
    }

    public static void main(String[] args) throws Exception {
        if (args.length != 3) throw new IllegalArgumentException("Expected Direct APK, Play inspection APK and Play AAB");
        String direct = pin("ANDROID_DISTRIBUTION_CERT_SHA256");
        String upload = pin("ANDROID_PLAY_UPLOAD_CERT_SHA256");
        verifyApk(new File(args[0]), direct);
        verifyApk(new File(args[1]), upload);
        verifyBundle(new File(args[2]), upload);
    }
}
