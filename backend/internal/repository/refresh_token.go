package repository
import(
	"context"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
	"github.com/google/uuid"
)


type RefreshTokenRepo struct{
	db *gorm.DB
}

func NewRefreshTokenRepo(db *gorm.DB) *RefreshTokenRepo{
	return &RefreshTokenRepo{
		db:db,
	}
}

func (r *RefreshTokenRepo) AddRefreshToken(ctx context.Context, rt *models.RefreshToken)error{
	res := r.db.WithContext(ctx).Create(rt)
	if res.Error !=nil{
		return res.Error
	}
	return nil
}

func (r *RefreshTokenRepo) FindIDByRefreshToken(ctx context.Context, rt models.RefreshToken)(uuid.UUID,error){
	var refreshToken models.RefreshToken
	res := r.db.WithContext(ctx).First(&refreshToken,"token_hash=?",rt.TokenHash)
	if res.Error != nil {
		return uuid.Nil, res.Error
	}
	return refreshToken.ID, nil
}

