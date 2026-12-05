package pe.edu.doramayer.portal;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;

@Service
final class PortalMfa {
    private static final String BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private final SecretKeySpec encryptionKey;

    PortalMfa(@Value("${portal.mfa.key:}") String encodedKey) {
        encryptionKey = decodeKey(encodedKey);
    }

    static boolean configured(String encodedKey) {
        return decodeKey(encodedKey) != null;
    }

    boolean configured() {
        return encryptionKey != null;
    }

    byte[] generate() {
        return PortalSecrets.randomBytes(20);
    }

    String encrypt(String username, byte[] secret) {
        var nonce = PortalSecrets.randomBytes(12);
        var encrypted = transform(Cipher.ENCRYPT_MODE, username, nonce, secret);
        return Base64.getEncoder().encodeToString(ByteBuffer.allocate(nonce.length + encrypted.length)
                .put(nonce).put(encrypted).array());
    }

    byte[] decrypt(String username, String encrypted) {
        var buffer = ByteBuffer.wrap(Base64.getDecoder().decode(encrypted));
        var nonce = new byte[12];
        buffer.get(nonce);
        var ciphertext = new byte[buffer.remaining()];
        buffer.get(ciphertext);
        return transform(Cipher.DECRYPT_MODE, username, nonce, ciphertext);
    }

    long matchingStep(byte[] key, String code, Instant now) {
        if (code == null || !code.matches("[0-9]{6}")) return -1;
        long current = now.getEpochSecond() / 30;
        for (long step = current + 1; step >= current - 1; step--) {
            if (PortalSecrets.same(code, codeAt(key, step))) return step;
        }
        return -1;
    }

    static String codeAt(byte[] key, long step) {
        try {
            var mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key, "HmacSHA1"));
            var hash = mac.doFinal(ByteBuffer.allocate(Long.BYTES).putLong(step).array());
            int offset = hash[hash.length - 1] & 0x0f;
            int code = (ByteBuffer.wrap(hash, offset, Integer.BYTES).getInt() & 0x7fffffff) % 1_000_000;
            return String.format(Locale.ROOT, "%06d", code);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException(ex);
        }
    }

    static String base32(byte[] secret) {
        var output = new StringBuilder((secret.length * 8 + 4) / 5);
        int bits = 0;
        int buffer = 0;
        for (byte value : secret) {
            buffer = (buffer << 8) | (value & 0xff);
            bits += 8;
            while (bits >= 5) {
                bits -= 5;
                output.append(BASE32.charAt((buffer >> bits) & 31));
            }
        }
        if (bits > 0) output.append(BASE32.charAt((buffer << (5 - bits)) & 31));
        return output.toString();
    }

    private byte[] transform(int mode, String username, byte[] nonce, byte[] payload) {
        try {
            var cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, encryptionKey, new GCMParameterSpec(128, nonce));
            cipher.updateAAD(username.getBytes(StandardCharsets.UTF_8));
            return cipher.doFinal(payload);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("No se pudo verificar el segundo factor.", ex);
        }
    }

    private static SecretKeySpec decodeKey(String encodedKey) {
        try {
            var bytes = Base64.getDecoder().decode(encodedKey);
            return bytes.length == 32 ? new SecretKeySpec(bytes, "AES") : null;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
