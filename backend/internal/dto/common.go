package dto

// Pagination is embedded in list query structs (?page=1&page_size=20).
type Pagination struct {
	Page     int `form:"page"`
	PageSize int `form:"page_size"`
}

func (p *Pagination) Normalize() {
	if p.Page < 1 {
		p.Page = 1
	}
	if p.PageSize < 1 {
		p.PageSize = 20
	}
	if p.PageSize > 100 {
		p.PageSize = 100
	}
}

func (p Pagination) Offset() int { return (p.Page - 1) * p.PageSize }

type PageResponse[T any] struct {
	Items    []T   `json:"items"`
	Page     int   `json:"page"`
	PageSize int   `json:"page_size"`
	Total    int64 `json:"total"`
}
