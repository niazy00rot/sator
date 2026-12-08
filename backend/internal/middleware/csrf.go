package middleware

import (
	"net/http"
	"net/url"

	"github.com/gin-gonic/gin"
)

// RequireAllowedOrigin is a lightweight CSRF check for the cookie-auth
// endpoints. Auth cookies are SameSite=None (the frontends are cross-origin),
// so a malicious site could otherwise trigger state-changing requests with
// the victim's cookies attached (login CSRF, refresh CSRF).
//
// Browsers always send Origin on credentialed POSTs, so: if Origin is
// present it must be in the CORS allowlist; if Origin is absent (non-browser
// clients such as the native apps and curl send neither header) the Referer
// is checked the same way when present. Safe methods are skipped.
func RequireAllowedOrigin() gin.HandlerFunc {
	return func(c *gin.Context) {
		switch c.Request.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
			c.Next()
			return
		}

		if origin := c.GetHeader("Origin"); origin != "" {
			if !AllowedOrigin(origin) {
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
					"error": "Origin not allowed",
				})
				return
			}
			c.Next()
			return
		}

		if referer := c.GetHeader("Referer"); referer != "" {
			refererURL, err := url.Parse(referer)
			if err != nil {
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
					"error": "Origin not allowed",
				})
				return
			}
			refererOrigin := refererURL.Scheme + "://" + refererURL.Host
			if !AllowedOrigin(refererOrigin) {
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
					"error": "Origin not allowed",
				})
				return
			}
		}

		c.Next()
	}
}
