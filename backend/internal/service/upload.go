package service

import (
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
	// maxProductImageBytes is the largest accepted product image.
	maxProductImageBytes = 5 << 20 // 5MB

	// productImageFolder is the Cloudinary folder product images are stored in.
	productImageFolder = "sator/products"
)

var allowedProductImageTypes = map[string]bool{
	"image/jpeg": true,
	"image/png":  true,
	"image/webp": true,
}

// CloudinaryUploader uploads and deletes product images on Cloudinary.
type CloudinaryUploader struct {
	cld *cloudinary.Cloudinary
}

// NewCloudinaryUploaderFromEnv builds an uploader from the Cloudinary
// environment variables. It returns an error when any of them is missing.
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

// UploadImage validates an uploaded file and stores it on Cloudinary,
// returning the secure URL and the public ID.
func (u *CloudinaryUploader) UploadImage(ctx context.Context, fh *multipart.FileHeader) (string, string, error) {
	if fh.Size > maxProductImageBytes {
		return "", "", fmt.Errorf("%w: image must be at most 5MB", ErrInvalidInput)
	}
	f, err := fh.Open()
	if err != nil {
		return "", "", fmt.Errorf("open uploaded file: %w", err)
	}
	defer f.Close()

	// Read the file once, capped at the limit, so a lying Content-Length
	// cannot make us upload more than allowed.
	data, err := io.ReadAll(io.LimitReader(f, maxProductImageBytes+1))
	if err != nil {
		return "", "", fmt.Errorf("read uploaded file: %w", err)
	}
	if len(data) > maxProductImageBytes {
		return "", "", fmt.Errorf("%w: image must be at most 5MB", ErrInvalidInput)
	}
	// Sniff the real content type from the bytes, not the client-sent header.
	if !allowedProductImageTypes[http.DetectContentType(data)] {
		return "", "", fmt.Errorf("%w: image must be JPEG, PNG or WebP", ErrInvalidInput)
	}

	noOverwrite := false
	res, err := u.cld.Upload.Upload(ctx, data, uploader.UploadParams{
		Folder:         productImageFolder,
		PublicID:       uuid.NewString(),
		ResourceType:   "image",
		UniqueFilename: &noOverwrite,
		Overwrite:      &noOverwrite,
	})
	if err != nil {
		return "", "", fmt.Errorf("upload image to Cloudinary: %w", err)
	}
	return res.SecureURL, res.PublicID, nil
}

// DeleteImage removes an image from Cloudinary by public ID. Best effort:
// callers ignore the error so a failed cleanup never fails the API call.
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
