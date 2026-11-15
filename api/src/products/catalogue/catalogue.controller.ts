import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { memoryStorage } from "multer";
import { Response } from "express";
import { AdminGuard } from "../../auth/guards/admin.guard";
import { CatalogueService } from "./catalogue.service";
import { ImportMode, makeWorkbook, MAX_BYTES } from "./catalogue-workbook";

class ImportBody {
  @IsIn(["catalogue", "stock"]) mode: ImportMode;
  @IsOptional() @IsString() @MaxLength(4096) token?: string;
}
const fileInterceptor = FileInterceptor("file", {
  storage: memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 2 },
  fileFilter: (_req, file, cb) =>
    cb(
      /\.xlsx$/i.test(file.originalname)
        ? null
        : new BadRequestException("Seuls les fichiers .xlsx sont acceptes."),
      /\.xlsx$/i.test(file.originalname),
    ),
});

@ApiTags("admin-catalogue")
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller("admin/catalogue")
export class CatalogueController {
  constructor(private catalogue: CatalogueService) {}

  private mode(value: string = "catalogue"): ImportMode {
    if (!["catalogue", "stock"].includes(value))
      throw new BadRequestException("Mode invalide.");
    return value as ImportMode;
  }
  private buffer(file?: Express.Multer.File) {
    if (!file)
      throw new BadRequestException(
        "Joignez un fichier .xlsx dans le champ file.",
      );
    return file.buffer;
  }
  private download(res: Response, buffer: Buffer, filename: string) {
    res.set({
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    });
    return res.send(buffer);
  }
  @Get("template")
  async template(@Query("mode") value: string, @Res() res: Response) {
    const mode = this.mode(value);
    return this.download(
      res,
      Buffer.from(await makeWorkbook(mode, [], true).xlsx.writeBuffer()),
      mode === "stock"
        ? "VIBIO_Stock_Update_Template.xlsx"
        : "VIBIO_Catalogue_Template.xlsx",
    );
  }
  @Get("export")
  async export(@Query("mode") value: string, @Res() res: Response) {
    const mode = this.mode(value);
    return this.download(
      res,
      await this.catalogue.export(mode),
      mode === "stock" ? "VIBIO_Stock.xlsx" : "VIBIO_Catalogue.xlsx",
    );
  }
  @Post("preview")
  @UseInterceptors(fileInterceptor)
  preview(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: ImportBody,
    @Req() req: any,
  ) {
    return this.catalogue.preview(this.buffer(file), dto.mode, req.user.id);
  }
  @Post("import")
  @UseInterceptors(fileInterceptor)
  apply(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: ImportBody,
    @Req() req: any,
  ) {
    if (!dto.token)
      throw new BadRequestException("Confirmez un apercu avant d importer.");
    return this.catalogue.apply(
      this.buffer(file),
      dto.mode,
      dto.token,
      req.user.id,
    );
  }
}
