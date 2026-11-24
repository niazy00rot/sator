
package middleware

import (
    "net/http"
    "os"
    "github.com/gin-gonic/gin"
    "github.com/golang-jwt/jwt/v5"
)

func Authenticate() gin.HandlerFunc {
    return func(c *gin.Context) {
        tokenString, err := c.Cookie("access_token")
        if err != nil {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "error": "Authentication required",
            })
            return
        }
        token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
            if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
                return nil, jwt.ErrSignatureInvalid
            }
            return []byte(os.Getenv("JWT_ACCESS_SECRET")), nil
        })
        if err != nil || !token.Valid {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "error": "Invalid or expired token",
            })
            return
        }
        claims, ok := token.Claims.(jwt.MapClaims)
        if !ok {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "error": "Invalid token claims",
            })
            return
        }
        userID, ok := claims["user_id"].(string)
        if !ok || userID == "" {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "error": "Invalid user information",
            })
            return
        }
        c.Set("user_id", userID)
        c.Next()
    }
}

// func Authorization() gin.HandlerFun{
// 	return func(){

// 	}
// }
