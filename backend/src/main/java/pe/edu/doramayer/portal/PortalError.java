package pe.edu.doramayer.portal;

import org.springframework.http.HttpStatus;

final class PortalError extends RuntimeException {
    private final HttpStatus status;

    PortalError(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    HttpStatus status() {
        return status;
    }
}
