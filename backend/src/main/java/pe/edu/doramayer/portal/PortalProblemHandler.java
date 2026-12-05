package pe.edu.doramayer.portal;

import org.springframework.core.annotation.Order;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@Order(-5)
@RestControllerAdvice(basePackages = "pe.edu.doramayer.portal")
final class PortalProblemHandler {
    @ExceptionHandler(PortalError.class)
    ProblemDetail handle(PortalError error) {
        return ProblemDetail.forStatusAndDetail(error.status(), error.getMessage());
    }
}
