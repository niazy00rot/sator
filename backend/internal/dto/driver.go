package dto

import "sator.local/backend/internal/models"

// DriverResponse is the public view of a delivery driver.
type DriverResponse struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Email string `json:"email"`
	Phone string `json:"phone"`
}

func NewDriverResponse(u models.User) DriverResponse {
	return DriverResponse{
		ID:    u.ID.String(),
		Name:  u.Name,
		Email: u.Email,
		Phone: u.Phone,
	}
}

func NewDriverResponses(list []models.User) []DriverResponse {
	out := make([]DriverResponse, 0, len(list))
	for _, u := range list {
		out = append(out, NewDriverResponse(u))
	}
	return out
}
