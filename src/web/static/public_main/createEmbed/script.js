const urlSearchParams = new URLSearchParams(window.location.search);
const params = Object.fromEntries(urlSearchParams.entries());

if (params.key) {
    $(document).ready(() => {
        $("#addField").click(() => {
            var currentFields = $("#fieldList").find("div").length;

            $("#fieldList").append(`<tr class="embedField">
                <td><input type="text" required class="form-control name" placeholder="Name (max. 256 characters)"></td>
                <td><input type="text" class="form-control value" required placeholder="Value (max. 1024 characters)"></td>
                <td><input type="checkbox" class="inline"></td>
                <td><button type="button" onclick="$(this).parent().parent().remove()" class="btn btn-danger deleteField">Delete field</button></td>
                </tr>`);

            if (currentFields == 0) {
                $("#fields>p").hide();
                $("#fieldListTable").show();
            }
        });

        $("#embedCreator").submit((e) => {
            var fields = [];

            $("#fieldList").children().toArray().map(x => {
                var field = $(x);

                fields.push({ name: field.find(".name").val(), value: field.find(".value").val(), inline: field.find(".inline").is(":checked") });
            });

            var data = {
                title: $("#embedCreator #title").val(),
                description: $("#embedCreator #description").val(),
                color: $("#embedCreator #color").val(),
                image: $("#embedCreator #imageURL").val(),
                fields: fields,
                author: $("#embedCreator #author").val(),
                footer: $("#embedCreator #footer").val(),
                includeTimestamp: $("#embedCreator #includeTimestamp").is(":checked")
            }

            $.ajax({
                type: "POST",
                url: "/api/createEmbed",
                contentType: "application/json",
                data: JSON.stringify({
                    key: params.key,
                    embed: data
                }),
                success: (data) => {
                    if (data.status == 200) {
                        Swal.fire({
                            title: "Embed created!",
                            html: "The embed has been successfully created and sent into the channel!<br><br><span style='font-size:25px'><b>Please close this site now</b></span>",
                            icon: "success",
                            heightAuto: false,
                            allowOutsideClick: false,
                            showConfirmButton: false
                        });
                    } else {
                        Swal.fire({
                            title: "Error!",
                            text: data.error,
                            icon: "error",
                            heightAuto: false
                        });
                    }
                }
            })

            return false;
        });
    })
} else location.href = "/";