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
	// maxImageBytes is the largest accepted image.
	maxImageBytes = 5 << 20 // 5MB

	// productImageFolder is the Cloudinary folder product images are stored in.
	productImageFolder = "sator/products"

	// restaurantImageFolder is the Cloudinary folder restaurant logos and covers are stored in.
	restaurantImageFolder = "sator/restaurants"
)

var allowedImageTypes = map[string]bool{
	"image/jpeg": true,
	"image/png":  true,
	"image/webp": true,
}

// CloudinaryUploader uploads and deletes images on Cloudinary.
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

// UploadImageTo validates an uploaded file and stores it on Cloudinary
// under the given folder, returning the secure URL and the public ID.
func (u *CloudinaryUploader) UploadImageTo(ctx context.Context, fh *multipart.FileHeader, folder string) (string, string, error) {
	if fh.Size > maxImageBytes {
		return "", "", fmt.Errorf("%w: image must be at most 5MB", ErrInvalidInput)
	}
	f, err := fh.Open()
	if err != nil {
		return "", "", fmt.Errorf("open uploaded file: %w", err)
	}
	defer f.Close()

	// Read the file once, capped at the limit, so a lying Content-Length
	// cannot make us upload more than allowed.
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
	// Cloudinary's Upload accepts a string (path/URL) or an io.Reader —
	// NOT []byte, which it rejects with "invalid file parameter of
	// unsupported type []uint8" (that was the live 500 on every upload).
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
	// Cloudinary's Go SDK does NOT return a Go error when Cloudinary
	// itself rejects the upload: it unmarshals the error JSON into the
	// result (res.Error.Message) and returns an empty SecureURL with a
	// nil error. Without this check the caller would save "" as the
	// image URL and report success while nothing was uploaded.
	if res.SecureURL == "" {
		if res.Error.Message != "" {
			return "", "", fmt.Errorf("upload image to Cloudinary: %s", res.Error.Message)
		}
		return "", "", fmt.Errorf("upload image to Cloudinary: empty secure_url in response")
	}
	return res.SecureURL, res.PublicID, nil
}

// UploadImage validates an uploaded file and stores it on Cloudinary
// under the product folder, returning the secure URL and the public ID.
func (u *CloudinaryUploader) UploadImage(ctx context.Context, fh *multipart.FileHeader) (string, string, error) {
	return u.UploadImageTo(ctx, fh, productImageFolder)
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
