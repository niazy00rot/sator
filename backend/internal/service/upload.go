package service

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"

	"github.com/cloudinary/cloudinary-go/v2"
	"github.com/cloudinary/cloudinary-go/v2/api/uploader"
	"github.com/google/uuid"
)

const (
	maxImageBytes = 5 << 20 // 5MB

	productImageFolder = "sator/products"

	restaurantImageFolder = "sator/restaurants"
)

var allowedImageTypes = map[string]bool{
	"image/jpeg": true,
	"image/png":  true,
	"image/webp": true,
}

type CloudinaryUploader struct {
	cld *cloudinary.Cloudinary
}

func NewCloudinaryUploaderFromEnv() (*CloudinaryUploader, error) {
	cloudName := os.Getenv("CLOUDINARY_CLOUD_NAME")
	apiKey := os.Getenv("CLOUDINARY_API_KEY")
	apiSecret := os.Getenv("CLOUDINARY_API_SECRET")
	if cloudName == "" || apiKey == "" || apiSecret == "" {
		return nil, fmt.Errorf("missing Cloudinary environment variables: set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET")
	}
	cld, err := cloudinary.NewFromParams(cloudName, apiKey, apiSecret)
	if err != nil {
		return nil, fmt.Errorf("create Cloudinary client: %w", err)
	}
	return &CloudinaryUploader{cld: cld}, nil
}

func (u *CloudinaryUploader) UploadImageTo(ctx context.Context, fh *multipart.FileHeader, folder string) (string, string, error) {
	if fh.Size > maxImageBytes {
		return "", "", fmt.Errorf("%w: image must be at most 5MB", ErrInvalidInput)
	}
	f, err := fh.Open()
	if err != nil {
		return "", "", fmt.Errorf("open uploaded file: %w", err)
	}
	defer f.Close()

	data, err := io.ReadAll(io.LimitReader(f, maxImageBytes+1))
	if err != nil {
		return "", "", fmt.Errorf("read uploaded file: %w", err)
	}
	if len(data) > maxImageBytes {
		return "", "", fmt.Errorf("%w: image must be at most 5MB", ErrInvalidInput)
	}
	// Sniff the real content type from the bytes, not the client-sent header.
	if !allowedImageTypes[http.DetectContentType(data)] {
		return "", "", fmt.Errorf("%w: image must be JPEG, PNG or WebP", ErrInvalidInput)
	}

	noOverwrite := false
	res, err := u.cld.Upload.Upload(ctx, bytes.NewReader(data), uploader.UploadParams{
		Folder:         folder,
		PublicID:       uuid.NewString(),
		ResourceType:   "image",
		UniqueFilename: &noOverwrite,
		Overwrite:      &noOverwrite,
	})
	if err != nil {
		return "", "", fmt.Errorf("upload image to Cloudinary: %w", err)
	}
	if res.SecureURL == "" {
		if res.Error.Message != "" {
			return "", "", fmt.Errorf("upload image to Cloudinary: %s", res.Error.Message)
		}
		return "", "", fmt.Errorf("upload image to Cloudinary: empty secure_url in response")
	}
	return res.SecureURL, res.PublicID, nil
}

func (u *CloudinaryUploader) UploadImage(ctx context.Context, fh *multipart.FileHeader) (string, string, error) {
	return u.UploadImageTo(ctx, fh, productImageFolder)
}

func (u *CloudinaryUploader) DeleteImage(ctx context.Context, publicID string) error {
	if publicID == "" {
		return nil
	}
	_, err := u.cld.Upload.Destroy(ctx, uploader.DestroyParams{PublicID: publicID})
	if err != nil {
		return fmt.Errorf("delete image from Cloudinary: %w", err)
	}
	return nil
}

func strVal(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
