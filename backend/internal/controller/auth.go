package controller
import(
	"errors"
	"net/http"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"sator.local/backend/internal/service"
)

type AuthController struct{
	authService *service.AuthService
}

func NewAuthController(authService *service.AuthService)*AuthController{
	return &AuthController{
		authService:authService,
	}
}


type RegisterRequest struct{
	Name string `json:"name" binding:"required"`
	Email string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required,min=8"`
	Phone string `json:"phone"`
}


func (c *AuthController) Register(ctx *gin.Context) {
    var req RegisterRequest

    if err := ctx.ShouldBindJSON(&req); err != nil {
        ctx.JSON(http.StatusBadRequest, gin.H{
            "error":   "Invalid registration data",
            "details": err.Error(),
        })
        return
    }

    input := service.RegisterRequest{
        Name:     req.Name,
        Email:    req.Email,
        Password: req.Password,
        Phone:    req.Phone,
    }

    response, err := c.authService.Register(
        ctx.Request.Context(),
        input,
    )

    if err != nil {
        if errors.Is(err, service.ErrEmailAlreadyExists) {
            ctx.JSON(http.StatusConflict, gin.H{
                "error": "Email already exists",
            })
            return
        }

        if errors.Is(err, gorm.ErrDuplicatedKey) {
            ctx.JSON(http.StatusConflict, gin.H{
                "error": "Email or phone already exists",
            })
            return
        }

        ctx.JSON(http.StatusInternalServerError, gin.H{
            "error": "Failed to register user",
        })
        return
    }

    // Access Token Cookie
    ctx.SetCookie(
        "access_token",
        response.AccessToken,
        15*60,
        "/",
        "",
        true,
        true,
    )

    // Refresh Token Cookie
    ctx.SetCookie(
        "refresh_token",
        response.RefreshToken,
        7*24*60*60,
        "/api/auth/refresh",
        "",
        true,
        true,
    )

    ctx.JSON(http.StatusCreated, gin.H{
        "message": "User registered successfully",
        "user": gin.H{
            "id":    response.User.ID,
            "name":  response.User.Name,
            "email": response.User.Email,
            "phone": response.User.Phone,
        },
    })
}


type LoginRequest struct{
	Email string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

func (c *AuthController) Login(ctx *gin.Context){
	var req LoginRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{
			"error": "Invalid login data",
			"details": err.Error(),
		})
		return
	}
	input := service.LoginRequest{
		Email: req.Email,
		Password: req.Password,
	}
	response,err:= c.authService.Login(ctx.Request.Context(),input)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{
			"error": "Invalid email or password",
		})
		return
	}
	
	    ctx.SetCookie(
        "access_token",
        response.AccessToken,
        15*60,
        "/",
        "",
        true,
        true,
    )

    ctx.SetCookie(
        "refresh_token",
        response.RefreshToken,
        7*24*60*60,
        "/api/auth/refresh",
        "",
        true,
        true,
    )
	
	ctx.JSON(http.StatusOK, gin.H{
		"message": "Login successful",
		"user": gin.H{
			"id": response.User.ID,
			"name": response.User.Name,
			"email": response.User.Email,
			"phone": response.User.Phone,
		},
	})
}


// GetMe retrieves the authenticated user's information.
func (c *AuthController) GetMe(ctx *gin.Context) {
    userID, exists := ctx.Get("user_id")
    if !exists {
        ctx.JSON(http.StatusUnauthorized, gin.H{
            "error": "User not authenticated",
        })
        return
    }
    userIDString, ok := userID.(string)
    if !ok {
        ctx.JSON(http.StatusUnauthorized, gin.H{
            "error": "Invalid user ID",
        })
        return
    }
    id, err := uuid.Parse(userIDString)
    if err != nil {
        ctx.JSON(http.StatusUnauthorized, gin.H{
            "error": "Invalid user ID",
        })
        return
    }
    user, err := c.authService.GetMe(ctx.Request.Context(), id)

    if err != nil {
        ctx.JSON(http.StatusInternalServerError, gin.H{
            "error": "Failed to retrieve user",
        })
        return
    }
    ctx.JSON(http.StatusOK, gin.H{
        "message": "User retrieved successfully",
        "data":    user,
    })
}
